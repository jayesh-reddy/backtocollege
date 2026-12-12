# Back to COLLEGE — Interactive 3D Campus Memory Archive

An interactive 3D web application built with **React + Three.js (`@react-three/fiber`, `@react-three/drei`) + Tailwind CSS + Framer Motion** and a **Node.js / Express** backend supporting **PostgreSQL + Supabase Storage / AWS S3** (plus zero-config local SQLite & HTTP Range streaming out of the box).

---

## Features Implemented

1. **Cinematic 3D Entry Portal (`Back to COLLEGE`)**
   - Pre-opening 3D hero title with celebratory lighting, glowing campus archway rings, floating Polaroid frames, and nostalgic fireflies.
   - Interactive **Enter Memories** flight button & **Register Number 3D Lookup** right on the landing path.
2. **Mandatory Uploader Identification & Multi-File Upload**
   - Requires validated **Register Number** and **Name** (plus optional Batch, Department, Event Tag, and Caption) before uploading.
   - Drag-and-drop multi-file uploader for images (`JPG`, `PNG`, `WebP`) and videos (`MP4`, `WebM`, `MOV`) with real-time XHR progress bars and client-side compressed thumbnail/video poster generation.
3. **Register Number 3D Viewer & One-by-One Auto-Scrolling Showcase**
   - Entering a Register Number flies the camera into dedicated Student 3D Mode gliding past all photos and videos uploaded by that student.
   - Main Showcase presents **each uploader one by one** along a luminous 3D Memory Avenue with **Pause/Resume**, **Prev/Next Uploader**, **Prev/Next Memory**, timeline scrubber, and click-to-focus.
4. **3D Camera Modes & Virtualization**
   - Switch between **Auto Tour**, **Free Orbit** (mouse + WASD/Arrow keys), and **Theatre Grid** (curved 3D amphitheatre wall).
   - Distance-based texture virtualization only mounts nearby frames' textures so thousands of uploads stay smooth.
5. **Save, Original-Quality Download & Per-Memory Feedback**
   - Bookmark memories to a persistent **Saved Collection** drawer.
   - Download any photo or video directly in **original quality** (`Content-Disposition: attachment`).
   - Every photo and video has a dedicated **Feedback & Reactions** panel (`Love`, `Laugh`, `Nostalgic` + timestamped comments).
6. **Nostalgic Ambient Audio & Lightbox Theatre**
   - Muted-by-default Web Audio ambient chord pad that automatically pauses when playing an uploaded video.
   - Fullscreen Lightbox with image zoom, HTTP Range-streamed video playback, and live feedback thread.

---

## Quick Start (Zero-Config Local Full-Stack Mode)

Requires **Node.js 22.5+** (tested on Node 24) and npm.

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
2. **Start API + 3D Frontend together:**
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000`
   - On first boot, the backend automatically initializes SQLite (`server/data/back-to-college.db`) and seeds 8 nostalgic sample campus memories across 4 students (`21CS101`, `21EC045`, `22ME018`, `20IT088`).

3. **Production Build & Single-Server Run:**
   ```bash
   npm run build
   npm start
   ```

---

## Scaling to Unlimited Cloud Storage & PostgreSQL

Copy `.env.example` to `.env` in `server/.env` (or root `.env`) to switch from local storage to cloud infrastructure:

### Option A: Supabase (PostgreSQL + Supabase Storage — Recommended for GitHub Pages Multi-Device Sync)
This lets `https://jayesh-reddy.github.io/backtocollege/` sync all uploaded photos, videos, comments, and reactions across **every device** directly from GitHub Pages without running a separate backend server:

1. Create a free [Supabase](https://supabase.com) project and run `supabase/schema.sql` in the **SQL Editor** (creates tables, public RLS policies, reaction RPC, and `college-memories` bucket).
2. In your GitHub repo **Settings → Secrets and variables → Actions → Variables**, add:
   - `VITE_SUPABASE_URL` = your Supabase Project URL (`https://<project>.supabase.co`)
   - `VITE_SUPABASE_ANON_KEY` = your Supabase `anon` public key
   - `VITE_SUPABASE_STORAGE_BUCKET` = `college-memories`
3. Re-run the **Deploy Back to COLLEGE to GitHub Pages** workflow (or push a commit to `main`). All uploads from any phone or computer will immediately appear on every device!

*(If running the Express server locally with Supabase, also set `DB_MODE=postgres`, `STORAGE_MODE=supabase`, `DATABASE_URL`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env`.)*

### Option B: AWS S3 / Cloudflare R2 + PostgreSQL
1. Run `supabase/schema.sql` on your PostgreSQL database.
2. Set `DB_MODE=postgres`, `STORAGE_MODE=s3`, and your `S3_*` credentials in `.env`.
