export interface User {
  id: string;
  username: string;
  password: string;
  role: "admin" | "user";
  balance: number;
}

export interface Car {
  id: string;
  model: string;
  price: number;
  ownerId: string;
  quantity: number;
}

export type Role = "admin" | "user";

export interface RegisterBody {
  username: string;
  password: string;
}

export interface LoginBody {
  username: string;
  password: string;
}

export interface CreateCarBody {
  model: string;
  price: number;
  quantity: number;
}

export interface UpdateCarBody {
  model?: string;
  price?: number;
  quantity?: number;
}

export interface UpdateUserBody {
  username?: string;
  password?: string;
  role?: Role;
  balance?: number;
}

export interface PurchaseEvent {
  carId: string;
  model: string;
  price: number;
  buyerId: string;
  buyerName: string;
  remaining: number;
  timestamp: string;
}

export interface FundBody {
  amount: number;
}
