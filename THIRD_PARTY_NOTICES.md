# Üçüncü taraf bağımlılıkları

Paket özgün uygulama kaynaklarını ve bağımlılık tanımlarını içerir; `node_modules` dağıtılmaz. Üçüncü taraf bağımlılıklar `npm ci` ile kendi lisansları altında kurulur. Dağıtımda onların lisans ve bildirimlerini koru.

- React / React DOM: MIT — https://github.com/facebook/react
- NestJS: MIT — https://github.com/nestjs/nest
- Vite: MIT — https://github.com/vitejs/vite
- TypeScript: Apache-2.0 — https://github.com/microsoft/TypeScript
- Lucide React: ISC — https://github.com/lucide-icons/lucide
- LiveKit JS / server SDK: Apache-2.0 — https://github.com/livekit
- Stripe Node SDK: MIT — https://github.com/stripe/stripe-node
- node-postgres, ioredis, Socket.IO, Zod, Helmet, cookie-parser, Nodemailer: kurulu paketlerin LICENSE dosyalarına bak.
- PGlite: Apache-2.0 / PostgreSQL bileşen bildirimleri — https://github.com/electric-sql/pglite
- jsdom, esbuild, Prettier: geliştirme/test araçları; kendi LICENSE dosyalarına bak.

Harici stok fotoğraf, uzaktan yüklenen font veya kullanıcı fotoğrafı içermez. Avatarlar, kullanıcı kendi fotoğrafını yüklemediyse baş harflerden üretilir. Sistem yazı tipi yığını kullanılır.
