import "dotenv/config";
import { createApp } from "./app.js";

const port = Number(process.env.PORT) || 3000;

const app = createApp();
const server = app.listen(port, () => {
  console.log(`Afiat server listening on http://localhost:${port}`);
});

// graceful shutdown
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
