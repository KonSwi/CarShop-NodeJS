## Plik do testów w Postman znajduje się w katalogu głównym: `Car shop API (Express + SQL).postman_collection.json`

## Serwer będzie działał pod adresem: http://localhost:3000/

### ------------------------------------------------------------------------

# Projekt Car Shop (Express + SQL)

## Opis

Projekt umożliwia rejestrację, logowanie, zarządzanie użytkownikami i samochodami oraz symulację zakupu samochodów.

W projekscie nie używamy plików json z danymi (`db/users.json`, `db/cars.json`). Dane są w Postgresie (Docker).

## Uruchomienie

1. **Skonfiguruj `.env`** (na podstawie `.env.example`):

   PORT=3000
   JWT_SECRET=super_secret_key
   PGHOST=127.0.0.1
   PGPORT=5433
   PGUSER=postgres
   PGPASSWORD=postgres
   PGDATABASE=carshop
   PGADMIN_DEFAULT_EMAIL=admin@admin.com
   PGADMIN_DEFAULT_PASSWORD=admin
   PGADMIN_PORT=5050

2. **Uruchom bazę danych (Docker):**
   docker compose up -d

   (W pgAdmin serwer dodaj jako: Host `db`, Port `5432`, DB `carshop`, User `postgres`, Password `postgres`)

3. **Zainstaluj paczki i odpal API (dev):**
   npm install
   npm run dev:express

## Uwaga

Konto administratora tworzy się automatycznie, podczas startu API:

- **Username:** admin
- **Password:** admin123

## Cele zadania

- CRUD dla users (create, read, update, delete)
- CRUD dla cars (create, read, update, delete)
- zapis do bazy danych w Postgresie (Docker)
- obsługa błędów
- logowanie
- rejestracja
- sprawdzanie roli/permissionów (admin widzi wszystko i może updatować wszystko, user może tylko swoje zasoby)
- ustawianie ciasteczka (dla chętnych refresh tokena i expire time)
- serwowanie frontendu z poziomu serwera jako pliki statyczne
- dopieszczenie frontendu
- SSE - (server side events), w momencie zakupu samochodu wysyłamy info do wszystkich podpiętych userów
- hack/fund, backdoor do zasilania konta usera
- pełne otypowanie
