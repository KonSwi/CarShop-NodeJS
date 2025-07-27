import fs from "fs";
import path from "path";
import bcrypt from "bcrypt";
import { User, Car } from "./types";

const usersFilePath = path.join(__dirname, "../db/users.json");
const carsFilePath = path.join(__dirname, "../db/cars.json");

export let users: User[] = [];
export let cars: Car[] = [];

export function loadUsers() {
  if (fs.existsSync(usersFilePath)) {
    const data = fs.readFileSync(usersFilePath, "utf-8");
    users = JSON.parse(data);
  } else {
    users = [];
  }
}

export function saveUsers(): Promise<void> {
  return fs.promises.writeFile(
    usersFilePath,
    JSON.stringify(users, null, 2),
    "utf-8"
  );
}

export function loadCars() {
  if (fs.existsSync(carsFilePath)) {
    const data = fs.readFileSync(carsFilePath, "utf-8");
    cars = JSON.parse(data);
  } else {
    cars = [];
  }
}

export function saveCars(): Promise<void> {
  return fs.promises.writeFile(
    carsFilePath,
    JSON.stringify(cars, null, 2),
    "utf-8"
  );
}

export async function ensureAllPasswordsHashed(): Promise<void> {
  let changed = false;

  for (const u of users) {
    const looksHashed =
      typeof u.password === "string" && u.password.startsWith("$2");

    if (!looksHashed) {
      u.password = await bcrypt.hash(u.password, 10);
      changed = true;
    }
  }

  if (changed) {
    await saveUsers();
  }
}
