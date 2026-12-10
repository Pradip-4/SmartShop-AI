# ShopSmart AI

Smart billing, inventory and AI demand forecasting for small shops. MSc IT project.

**Live app:** https://smart-shop-ai-tawny.vercel.app  
**API:** https://shopsmart-ai-api.onrender.com

## What it does

- **Billing / POS:** search products, build a cart, discounts, GST, payment method and status, printable receipts.
- **Inventory:** purchases, customer returns, damaged goods and stock counts, with a full stock history. Stock changes only through recorded movements.
- **Dashboard and reports:** sales, transactions, low-stock alerts, daily/weekly/monthly trends, product-wise sales and gross margin.
- **AI demand forecasting:** moving-average forecasts per product, reorder points with safety stock, suggested order quantities, data-quality warnings, and accuracy measured with MAE, WAPE and bias.
- **Roles:** owner (everything in their shop), cashier (billing, products, own bills), admin (user management). Each shop's data is separate.

## Tech stack

React 19, Vite, Tailwind CSS, Recharts | Node.js, Express 5 | MongoDB Atlas, Mongoose | JWT and bcrypt

## Forecasting method

1. Daily units sold per product over the last 90 finished days (zero-sale days count as 0).
2. Average daily demand = mean of the last 7, 14 or 28 days.
3. Safety stock = z x standard deviation x square root of lead time.
4. Reorder point = average daily demand x lead time + safety stock.
5. Suggested order = (average x (lead time + period) + safety stock) - current stock, when stock is at or below the reorder point.

Accuracy is measured by replaying the method on the last 28 days and comparing it with a "same as yesterday" guess.

## Run it locally

Requirements: Node.js 20 or newer, a MongoDB Atlas cluster.

```bash
# backend
cd server
cp .env.example .env      # then fill in MONGO_URI and JWT_SECRET
npm install
npm run dev               # http://localhost:5000

# frontend (second terminal)
cd client
cp .env.example .env
npm install
npm run dev               # http://localhost:5173
```

Register a shop at `/register`. The first account of a shop is its owner and can add cashiers.

### Environment variables

| File | Name | Purpose |
|---|---|---|
| server/.env | `MONGO_URI` | MongoDB connection string |
| server/.env | `JWT_SECRET` | Long random text used to sign logins |
| server/.env | `JWT_EXPIRES_IN` | Login lifetime, e.g. `7d` |
| server/.env | `CLIENT_URL` | Allowed website address(es), comma separated |
| client/.env | `VITE_API_URL` | API address, ending in `/api` |

## Scripts (server)

| Command | What it does |
|---|---|
| `npm run dev` | Start the API with auto-restart |
| `npm test` | 28 unit tests (no database needed) |
| `npm run test:api` | 55 API tests against the running server |
| `npm run postman` | Build the Postman collection (58 requests) |
| `npm run seed:sales -- owner@email.com 75` | Add demo sales history for forecasting |
| `npm run evaluate:forecast -- owner@email.com` | Forecast accuracy report |
| `npm run test:cleanup` | Remove test shops created by the tests |

## Deployment

Frontend on Vercel, API on Render, database on MongoDB Atlas.