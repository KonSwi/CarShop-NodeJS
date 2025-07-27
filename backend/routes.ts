import { IncomingMessage, ServerResponse } from "http";
import { parse } from "url";

import {
  parseBody,
  sendJson,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
} from "./utils";

import { users, saveUsers, cars, saveCars } from "./db";
import { generateToken, setAuthCookie, clearAuthCookie } from "./auth";
import {
  User,
  Car,
  RegisterBody,
  LoginBody,
  CreateCarBody,
  UpdateCarBody,
  UpdateUserBody,
  PurchaseEvent,
  FundBody,
} from "./types";
import { randomUUID } from "crypto";
import { withAuth } from "./middleware";
import bcrypt from "bcrypt";

const sseClients: Set<ServerResponse> = new Set();

function broadcastSSE(
  event: string,
  data: PurchaseEvent | Record<string, unknown>
): void {
  const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

// Główny router

export async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const parsedUrl = parse(req.url || "", true);
  const { pathname } = parsedUrl;

  //  POST /register
  if (req.method === "POST" && pathname === "/register") {
    const { username, password } = await parseBody<RegisterBody>(req);

    if (
      typeof username !== "string" ||
      !username.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return void badRequest(res, "Dane są niepoprawne.");
    }
    if (users.some((u: User) => u.username === username)) {
      return void badRequest(res, "Dane są niepoprawne.");
    }

    const hashed = await bcrypt.hash(password, 10);
    const newUser: User = {
      id: randomUUID(),
      username: username.trim(),
      password: hashed,
      role: "user",
      balance: 0,
    };

    users.push(newUser);
    await saveUsers();

    const token = generateToken(newUser.id, newUser.role);
    setAuthCookie(res, token);

    return void sendJson(res, 201, {
      message: "Rejestracja użytkownika zakończona pomyślnie.",
    });
  }

  //  POST /login
  if (req.method === "POST" && pathname === "/login") {
    const { username, password } = await parseBody<LoginBody>(req);

    const user = users.find((u: User) => u.username === username);
    if (!user)
      return void unauthorized(res, "Nieprawidłowy login i/lub hasło!");

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid)
      return void unauthorized(res, "Nieprawidłowy login i/lub hasło!");

    const token = generateToken(user.id, user.role);
    setAuthCookie(res, token);

    return void sendJson(res, 200, { message: "Zalogowano." });
  }

  //  GET /aktualny użytkownik
  if (req.method === "GET" && pathname === "/me") {
    return void withAuth(req, res, ["admin", "user"], (currentUser: User) => {
      const { password: _pw, ...safe } = currentUser;
      return sendJson(res, 200, safe as Omit<User, "password">);
    });
  }

  //  GET /users (admin)
  if (req.method === "GET" && pathname === "/users") {
    return void withAuth(req, res, ["admin"], () => {
      const safeUsers = users.map(
        ({ password: _pw, ...rest }): Omit<User, "password"> =>
          rest as Omit<User, "password">
      );
      return sendJson(res, 200, safeUsers);
    });
  }

  //  GET /users/:id
  const userIdMatch = pathname?.match(/^\/users\/([^\/]+)$/);
  if (req.method === "GET" && userIdMatch) {
    const requestedId = userIdMatch[1];

    return void withAuth(req, res, ["admin", "user"], (currentUser: User) => {
      if (currentUser.role === "user" && currentUser.id !== requestedId) {
        return forbidden(res);
      }

      const target = users.find((u) => u.id === requestedId);
      if (!target) return notFound(res);

      const { password: _pw, ...safeUser } = target;
      return sendJson(res, 200, safeUser as Omit<User, "password">);
    });
  }

  //  PUT /users/:id
  const putUserMatch = pathname?.match(/^\/users\/([^\/]+)$/);
  if (req.method === "PUT" && putUserMatch) {
    const targetId = putUserMatch[1];

    return void withAuth(
      req,
      res,
      ["admin", "user"],
      async (currentUser: User) => {
        if (currentUser.role === "user" && currentUser.id !== targetId) {
          return forbidden(res);
        }

        const user = users.find((u) => u.id === targetId);
        if (!user) return notFound(res);

        const { username, password, role, balance } =
          await parseBody<UpdateUserBody>(req);

        if (username !== undefined) {
          if (typeof username !== "string" || !username.trim()) {
            return badRequest(res, "Pole 'username' nie może być puste.");
          }
          const exists = users.some(
            (u) => u.username === username && u.id !== targetId
          );
          if (exists)
            return badRequest(res, "Wystąpił błąd. Spróbuj ponownie.");
          user.username = username.trim();
        }

        if (password !== undefined) {
          if (typeof password !== "string" || !password) {
            return badRequest(res, "Pole 'password' nie może być puste.");
          }
          user.password = await bcrypt.hash(password, 10);
        }

        if (role !== undefined || balance !== undefined) {
          if (currentUser.role !== "admin") {
            return forbidden(
              res,
              "Forbidden: only admin can change 'role' or 'balance'."
            );
          }
        }

        if (role !== undefined) {
          if (role !== "admin" && role !== "user") {
            return badRequest(
              res,
              "Pole 'role' przyjmuje tylko 'admin' lub 'user'."
            );
          }
          user.role = role;
        }

        if (balance !== undefined) {
          if (typeof balance !== "number" || balance < 0) {
            return badRequest(res, "Pole 'balance' musi być liczbą ≥ 0.");
          }
          user.balance = balance;
        }

        await saveUsers();

        const { password: _pw, ...safeUser } = user;
        return sendJson(res, 200, safeUser as Omit<User, "password">);
      }
    );
  }

  // DELETE /users/:id
  const delUserMatch = pathname?.match(/^\/users\/([^\/]+)$/);
  if (req.method === "DELETE" && delUserMatch) {
    const targetId = delUserMatch[1];

    return void withAuth(
      req,
      res,
      ["admin", "user"],
      async (currentUser: User) => {
        if (currentUser.role === "user" && currentUser.id !== targetId) {
          return forbidden(res);
        }

        const index = users.findIndex((u) => u.id === targetId);
        if (index === -1) return notFound(res);

        users.splice(index, 1);
        await saveUsers();

        return sendJson(res, 200, { message: "Uzytkownik został usunięty." });
      }
    );
  }

  // POST /users/:id/fund (admin)
  const fundUserMatch = pathname?.match(/^\/users\/([^\/]+)\/fund$/);
  if (req.method === "POST" && fundUserMatch) {
    const targetId = fundUserMatch[1];

    return void withAuth(req, res, ["admin"], async () => {
      const { amount } = await parseBody<FundBody>(req);

      if (
        typeof amount !== "number" ||
        !Number.isFinite(amount) ||
        amount <= 0
      ) {
        return badRequest(res, "Pole 'amount' musi być liczbą dodatnią.");
      }

      if (amount > 1_000_000) {
        return badRequest(res, "Zbyt duża kwota. Limit wynosi 1 000 000).");
      }

      const target = users.find((u) => u.id === targetId);
      if (!target) return notFound(res);

      target.balance += amount;
      await saveUsers();

      return sendJson(res, 200, {
        message: "User funded",
        userId: target.id,
        added: amount,
        balance: target.balance,
      });
    });
  }

  //  GET /cars
  if (req.method === "GET" && pathname === "/cars") {
    return void withAuth(req, res, ["admin", "user"], () => {
      return sendJson<Car[]>(res, 200, cars);
    });
  }

  //  GET /cars/:id
  const carIdMatch = pathname?.match(/^\/cars\/([^\/]+)$/);
  if (req.method === "GET" && carIdMatch) {
    const requestedCarId = carIdMatch[1];

    return void withAuth(req, res, ["admin", "user"], () => {
      const car = cars.find((c) => c.id === requestedCarId);
      if (!car) return notFound(res);
      return sendJson<Car>(res, 200, car);
    });
  }

  //  POST /cars (admin)
  if (req.method === "POST" && pathname === "/cars") {
    return void withAuth(req, res, ["admin"], async () => {
      const { model, price, quantity } = await parseBody<CreateCarBody>(req);

      if (typeof model !== "string" || !model.trim()) {
        return badRequest(res, "Pole 'model' jest wymagane.");
      }
      if (typeof price !== "number" || !(price > 0)) {
        return badRequest(res, "Pole 'price' musi być liczbą > 0.");
      }
      if (!Number.isInteger(quantity) || quantity < 0) {
        return badRequest(res, "Pole 'quantity' musi być liczbą ≥ 0.");
      }

      const newCar: Car = {
        id: randomUUID(),
        model: model.trim(),
        price,
        ownerId: "",
        quantity,
      };

      cars.push(newCar);
      await saveCars();

      return sendJson<Car>(res, 201, newCar);
    });
  }

  //  PUT /cars/:id (admin)
  const putMatch = pathname?.match(/^\/cars\/([^\/]+)$/);
  if (req.method === "PUT" && putMatch) {
    const carId = putMatch[1];

    return void withAuth(req, res, ["admin"], async () => {
      const car = cars.find((c) => c.id === carId);
      if (!car) return notFound(res);

      const { model, price, quantity } = await parseBody<UpdateCarBody>(req);

      if (model !== undefined) {
        if (typeof model !== "string" || !model.trim()) {
          return badRequest(res, "Pole 'model' jest wymagane.");
        }
        car.model = model.trim();
      }

      if (price !== undefined) {
        if (typeof price !== "number" || !(price > 0)) {
          return badRequest(res, "Pole 'price' musi być liczbą > 0.");
        }
        car.price = price;
      }

      if (quantity !== undefined) {
        if (!Number.isInteger(quantity) || quantity < 0) {
          return badRequest(res, "Pole 'quantity' musi być liczbą ≥ 0.");
        }
        car.quantity = quantity;
      }

      await saveCars();

      return sendJson<Car>(res, 200, car);
    });
  }

  //  DELETE /cars/:id (admin)
  const delMatch = pathname?.match(/^\/cars\/([^\/]+)$/);
  if (req.method === "DELETE" && delMatch) {
    const carId = delMatch[1];

    return void withAuth(req, res, ["admin"], async () => {
      const index = cars.findIndex((c) => c.id === carId);
      if (index === -1) return notFound(res);

      cars.splice(index, 1);
      await saveCars();

      return sendJson(res, 200, { message: "Samochód został usunięty." });
    });
  }

  //  GET /events (SSE)
  if (req.method === "GET" && pathname === "/events") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    res.write(
      `event: hello\ndata: ${JSON.stringify({ message: "connected" })}\n\n`
    );

    sseClients.add(res);
    req.on("close", () => {
      sseClients.delete(res);
    });

    return;
  }

  //  POST /cars/:id/buy
  const buyMatch = pathname?.match(/^\/cars\/([^\/]+)\/buy$/);
  if (req.method === "POST" && buyMatch) {
    const carId = buyMatch[1];

    return void withAuth(
      req,
      res,
      ["admin", "user"],
      async (currentUser: User) => {
        const car = cars.find((c) => c.id === carId);
        if (!car) return notFound(res);

        const buyer = users.find((u) => u.id === currentUser.id);
        if (!buyer) return unauthorized(res, "Not authenticated");

        if (car.quantity <= 0) return badRequest(res, "Brak na stanie.");
        if (buyer.balance < car.price)
          return badRequest(res, "Niewystarczające saldo.");

        buyer.balance -= car.price;
        car.quantity -= 1;
        if (car.quantity === 0) {
          car.ownerId = buyer.id;
        }

        await saveUsers();
        await saveCars();

        const evt: PurchaseEvent = {
          carId: car.id,
          model: car.model,
          price: car.price,
          buyerId: buyer.id,
          buyerName: buyer.username,
          remaining: car.quantity,
          timestamp: new Date().toISOString(),
        };
        broadcastSSE("purchase", evt);

        return sendJson(res, 200, {
          message: "Kupiony",
          car,
          balance: buyer.balance,
        });
      }
    );
  }

  //  POST /logout
  if (req.method === "POST" && pathname === "/logout") {
    clearAuthCookie(res);
    return void sendJson(res, 200, { message: "Wylogowano." });
  }

  return void notFound(res);
}
