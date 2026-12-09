# JEE Test Tracker (WTM • CTA • Benchmark)

Phone-first, offline-capable PWA for tracking weekly **WTM (Mains)** and **CTA (Advance)** tests with Maths, Physics, Chemistry marks, All India Ranks (AIR), Question Paper & Answer Sheet PDF uploads, and separate **Benchmark** tracking.

## Upload This Project to GitHub (Do Not Copy `node_modules`)

Git is already initialized on `main` in this folder, and `.gitignore` automatically skips `node_modules` and `dist` so only the clean source files are uploaded.

1. Create a new **empty** repository on [github.com/new](https://github.com/new) (leave *Add a README* and *.gitignore* unchecked).
2. Open PowerShell inside `c:\Users\Dev\Desktop\JEE` and run:
   ```powershell
   git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO>.git
   git push -u origin main
   ```
3. To host it live for your phone on **GitHub Pages**:
   - Open your GitHub repository → **Settings** → **Pages**.
   - Under **Build and deployment → Source**, choose **GitHub Actions**.
   - Within ~1 minute, your app goes live at `https://<YOUR_USERNAME>.github.io/<YOUR_REPO>/`.
   - Open that link on your phone and tap **Add to Home Screen** to install it as an offline app.

## Local Development

```powershell
npm install
npm test
npm run dev -- --host
```
