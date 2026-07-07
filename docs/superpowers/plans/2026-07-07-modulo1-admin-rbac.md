# Módulo 1: Admin + RBAC — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffold the Next.js 14 project from scratch, run the Module 1 database migration (organizations, profiles, audit_logs + RLS), implement route-level auth protection, login page, and the admin panel where `admin_master` can invite teammates, change roles, and delete users — with session invalidation on role change.

**Architecture:** Next.js 14 App Router with three route groups — `(auth)`, `(internal)`, `(external)`. Supabase Auth JWT carries `user_type`, `organization_id`, `role`, and `client_id` in `app_metadata`; RLS policies read these claims directly, with no extra DB round-trips. All privileged operations (invite, role change, delete) run exclusively in Server Actions using the service-role client.

**Tech Stack:** Next.js 14, React 18, TypeScript 5, Tailwind CSS 3, @supabase/ssr, @supabase/supabase-js v2, Supabase Cloud (free tier).

## Global Constraints

- Next.js version: `^14.2.29` — do NOT upgrade to 15 (React 19 not supported in this plan)
- React version: `^18.3` — matches Next.js 14
- Supabase client: `@supabase/ssr ^0.5` + `@supabase/supabase-js ^2.49`
- All privileged operations (Admin API calls, encryption, integrations) → Server Actions only, never client components
- `organization_id` must be present on every table — no exceptions (see ARCHITECTURE.md)
- RLS enabled on every table — no exceptions
- Service-role key (`SUPABASE_SERVICE_ROLE_KEY`) never exposed to the browser; only imported in server-only files
- Path alias `@/*` maps to `./src/*`
- Language: Portuguese in all UI copy
- Column naming: never use PostgreSQL reserved words — `trigger_type` not `trigger`, `block_type` not `type`
- `profiles.client_id` does NOT exist in Module 1 — it is added via ALTER in Module 2

---

## File Map

| File | Purpose |
|---|---|
| `package.json` | Next.js 14 dependencies (replaces old Vite config) |
| `next.config.mjs` | Next.js config |
| `tsconfig.json` | TypeScript config with `@/*` alias |
| `tailwind.config.ts` | Tailwind content paths |
| `postcss.config.mjs` | PostCSS for Tailwind |
| `.env.local.example` | Environment variable template |
| `src/app/layout.tsx` | Root layout (HTML shell + globals.css) |
| `src/app/page.tsx` | Root page — redirects to `/login` |
| `src/app/globals.css` | Tailwind directives |
| `src/app/auth/callback/route.ts` | Exchanges Supabase auth code for session (invite flow) |
| `src/app/(auth)/login/page.tsx` | Login page shell |
| `src/components/auth/LoginForm.tsx` | Client-side login form |
| `src/app/(internal)/layout.tsx` | Internal layout — verifies user_type, renders sidebar |
| `src/app/(internal)/dashboard/page.tsx` | Dashboard stub (placeholder for Module 2+) |
| `src/app/(internal)/admin/page.tsx` | Admin page — user list + invite form |
| `src/app/(internal)/admin/actions.ts` | Server Actions: inviteUser, updateUserRole, deleteUser |
| `src/components/internal/Sidebar.tsx` | Navigation sidebar |
| `src/components/admin/UserRow.tsx` | Single user row with inline role selector + delete |
| `src/components/admin/InviteForm.tsx` | Invite new member form |
| `src/lib/supabase/client.ts` | Browser Supabase client |
| `src/lib/supabase/server.ts` | Server Supabase client (Server Components + Actions) |
| `src/lib/supabase/admin.ts` | Service-role client — server-only |
| `src/lib/supabase/middleware.ts` | Middleware Supabase client + session refresh |
| `src/lib/audit.ts` | Audit log write helper |
| `src/middleware.ts` | Route protection + user_type-based redirect |
| `src/types/database.ts` | TypeScript types for Module 1 tables |
| `supabase/migrations/20260707000001_module1_admin_rbac.sql` | Full DDL + RLS for organizations, audit_logs, profiles |

---

## Task 1: Project Scaffold (Replace Vite with Next.js 14)

> The directory currently contains a Vite+React project (old financial management system). This task removes it and scaffolds Next.js 14 in its place. The `docs/`, `supabase/`, and `ARCHITECTURE.md` are kept.

**Files:**
- Delete: `vite.config.ts`, `eslint.config.js`, `index.html`, `tsconfig.app.json`, `tsconfig.node.json`, `dist/`, `src/` (old), `public/`
- Create: `package.json`, `next.config.mjs`, `tsconfig.json`, `tailwind.config.ts`, `postcss.config.mjs`, `.env.local.example`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `public/.gitkeep`

**Interfaces:**
- Produces: running `npm run dev` starts Next.js dev server on port 3000 with no errors

- [ ] **Step 1: Remove old Vite project files**

```bash
cd /Users/joaopbrambilla/sistema-agencia
rm -rf vite.config.ts eslint.config.js index.html tsconfig.app.json tsconfig.node.json dist src public
rm -rf node_modules package-lock.json
```

- [ ] **Step 2: Create `package.json`**

```json
{
  "name": "sistema-agencia",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "type-check": "tsc --noEmit"
  },
  "dependencies": {
    "next": "^14.2.29",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "@supabase/ssr": "^0.5.2",
    "@supabase/supabase-js": "^2.49.4"
  },
  "devDependencies": {
    "@types/node": "^20",
    "@types/react": "^18",
    "@types/react-dom": "^18",
    "autoprefixer": "^10.4.21",
    "eslint": "^8",
    "eslint-config-next": "^14.2.29",
    "postcss": "^8.5.3",
    "tailwindcss": "^3.4.17",
    "typescript": "^5"
  }
}
```

- [ ] **Step 3: Create `next.config.mjs`**

```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {}
export default nextConfig
```

- [ ] **Step 4: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 5: Create `tailwind.config.ts`**

```typescript
import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: { extend: {} },
  plugins: [],
}
export default config
```

- [ ] **Step 6: Create `postcss.config.mjs`**

```javascript
const config = {
  plugins: { tailwindcss: {}, autoprefixer: {} },
}
export default config
```

- [ ] **Step 7: Create `.env.local.example`**

```env
# Supabase (public — safe to expose in browser)
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# Supabase (private — server only, NEVER expose to browser)
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_URL=postgresql://postgres.xxxx:password@aws-0-xx.pooler.supabase.com:6543/postgres?pgbouncer=true&prepare=false

# App
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Security (Module 2+)
# CREDENTIALS_SECRET=   # 32-byte hex for AES-256 — add when building Module 2
# WEBHOOK_SECRET=        # random string — add when building Module 3
```

- [ ] **Step 8: Create `public/.gitkeep`** (empty file so git tracks the public directory)

- [ ] **Step 9: Create `src/app/globals.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 10: Create `src/app/layout.tsx`**

```typescript
import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Brambilla Digital',
  description: 'Sistema Operacional Brambilla Digital',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="bg-gray-50 text-gray-900">{children}</body>
    </html>
  )
}
```

- [ ] **Step 11: Create `src/app/page.tsx`**

```typescript
import { redirect } from 'next/navigation'

export default function RootPage() {
  redirect('/login')
}
```

- [ ] **Step 12: Install dependencies**

```bash
npm install
```

Expected: no errors, `node_modules/` created.

- [ ] **Step 13: Verify TypeScript compiles**

```bash
npm run type-check
```

Expected: exits with 0 errors (Next.js generates `next-env.d.ts` on first build, so run `npm run dev` once first if needed, then Ctrl+C, then `npm run type-check`).

- [ ] **Step 14: Commit**

```bash
git init
git add package.json next.config.mjs tsconfig.json tailwind.config.ts postcss.config.mjs .env.local.example public/.gitkeep src/app/globals.css src/app/layout.tsx src/app/page.tsx ARCHITECTURE.md docs/
git commit -m "feat: scaffold Next.js 14 project (replaces Vite)"
```

---

## Task 2: Supabase Client Utilities + TypeScript Types

**Files:**
- Create: `src/types/database.ts`
- Create: `src/lib/supabase/client.ts`
- Create: `src/lib/supabase/server.ts`
- Create: `src/lib/supabase/admin.ts`
- Create: `src/lib/supabase/middleware.ts`
- Create: `src/lib/audit.ts`
- Create: `.env.local` (copy from `.env.local.example`, fill in real values)

**Interfaces:**
- Produces: `createClient()` (browser), `createClient()` (server/async), `createAdminClient()` (service role), `updateSession()` (middleware), `writeAuditLog()` — all typed and importable

- [ ] **Step 1: Create `src/types/database.ts`**

```typescript
export type UserType = 'internal' | 'external'
export type UserRole = 'admin_master' | 'gestor' | 'sdr' | 'designer' | 'editor'

export interface Organization {
  id: string
  name: string
  slug: string
  plan: string
  settings: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface Profile {
  id: string
  organization_id: string
  user_type: UserType
  role: UserRole | null
  full_name: string | null
  avatar_url: string | null
  phone: string | null
  created_at: string
  updated_at: string
  // NOTE: client_id is NOT here — it is added via ALTER TABLE in Module 2
}

export interface AuditLog {
  id: string
  organization_id: string
  actor_id: string | null  // no FK — audit records must outlive their actors
  action: 'insert' | 'update' | 'delete'
  table_name: string
  record_id: string
  diff: Record<string, unknown> | null
  created_at: string
}

// Shape of app_metadata inside the Supabase JWT
export interface AppMetadata {
  user_type: UserType
  organization_id: string
  role?: UserRole        // only for internal users
  client_id?: string     // only for external users (added in Module 2)
}
```

- [ ] **Step 2: Create `src/lib/supabase/client.ts`**

```typescript
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
```

- [ ] **Step 3: Create `src/lib/supabase/server.ts`**

```typescript
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Silently ignored when called from a Server Component
          }
        },
      },
    }
  )
}
```

- [ ] **Step 4: Create `src/lib/supabase/admin.ts`**

```typescript
import { createClient } from '@supabase/supabase-js'

// Service-role client — bypasses RLS by design.
// Import ONLY in Server Actions and API route handlers.
// NEVER import in client components or pages that run in the browser.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    }
  )
}
```

- [ ] **Step 5: Create `src/lib/supabase/middleware.ts`**

```typescript
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // IMPORTANT: always call getUser() (not getSession()) — validates token server-side
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return { supabaseResponse, user }
}
```

- [ ] **Step 6: Create `src/lib/audit.ts`**

```typescript
import { createAdminClient } from '@/lib/supabase/admin'
import type { AuditLog } from '@/types/database'

type AuditEntry = Omit<AuditLog, 'id' | 'created_at'>

// Write an audit log entry via service role — bypasses RLS (no user INSERT policy on audit_logs).
// Call from Server Actions only.
export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  const admin = createAdminClient()
  const { error } = await admin.from('audit_logs').insert(entry)
  if (error) {
    // Audit log failures must not break the main operation — log and continue
    console.error('[audit] failed to write log:', error.message, entry)
  }
}
```

- [ ] **Step 7: Copy `.env.local.example` to `.env.local` and fill in real Supabase credentials**

Open the Supabase project dashboard → Settings → API. Copy:
- `NEXT_PUBLIC_SUPABASE_URL` — Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — anon/public key
- `SUPABASE_SERVICE_ROLE_KEY` — service_role key (keep secret)
- `SUPABASE_DB_URL` — connection string from Settings → Database → Connection pooling (Transaction mode, port 6543). Append `?pgbouncer=true&prepare=false`.
- `NEXT_PUBLIC_SITE_URL` — `http://localhost:3000` for local dev

- [ ] **Step 8: Verify TypeScript compiles**

```bash
npm run type-check
```

Expected: 0 errors.

- [ ] **Step 9: Commit**

```bash
git add src/types/ src/lib/ .env.local.example
git commit -m "feat: add Supabase clients, TypeScript types, and audit log helper"
```

---

## Task 3: Database Migration

> Clears the old financial-management migration and creates the Module 1 migration. Run in Supabase via the SQL Editor (Dashboard) or `supabase db push`.

**Files:**
- Delete: `supabase/migrations/001_initial_schema.sql`
- Create: `supabase/migrations/20260707000001_module1_admin_rbac.sql`

**Interfaces:**
- Produces: `organizations`, `audit_logs`, `profiles` tables in Supabase; `set_updated_at()` function; all three tables with RLS enabled and correct policies

- [ ] **Step 1: Remove old migration**

```bash
rm supabase/migrations/001_initial_schema.sql
```

- [ ] **Step 2: Create `supabase/migrations/20260707000001_module1_admin_rbac.sql`**

```sql
-- ============================================================
-- MODULE 1: Admin + RBAC
-- organizations → audit_logs → profiles
-- set_updated_at() trigger function (used by all modules)
-- RLS for Module 1 tables only
-- ============================================================

-- ============================================================
-- 1. ORGANIZATIONS
-- ============================================================
CREATE TABLE organizations (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text        NOT NULL,
  slug       text        UNIQUE NOT NULL,
  plan       text        DEFAULT 'free',
  settings   jsonb       DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- ============================================================
-- 2. AUDIT LOGS
-- actor_id is uuid without FK — audit records must outlive their actors.
-- Created before profiles to avoid circular dependency.
-- INSERT is service-role only (no user-level INSERT policy).
-- ============================================================
CREATE TABLE audit_logs (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id),
  actor_id        uuid,
  action          text        NOT NULL CHECK (action IN ('insert', 'update', 'delete')),
  table_name      text        NOT NULL,
  record_id       uuid        NOT NULL,
  diff            jsonb,
  created_at      timestamptz DEFAULT now()
);

CREATE INDEX ON audit_logs (organization_id, table_name, record_id);

-- ============================================================
-- 3. PROFILES
-- client_id column NOT included here — added via ALTER in Module 2
-- after the clients table exists.
-- INSERT is service-role only (invite flow via Server Action).
-- DELETE is service-role only (via auth.admin.deleteUser + CASCADE).
-- ============================================================
CREATE TABLE profiles (
  id              uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid        NOT NULL REFERENCES organizations(id),
  user_type       text        NOT NULL CHECK (user_type IN ('internal', 'external')),
  role            text        CHECK (role IN ('admin_master', 'gestor', 'sdr', 'designer', 'editor')),
  full_name       text,
  avatar_url      text,
  phone           text,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now(),
  CONSTRAINT internal_must_have_role
    CHECK (user_type != 'internal' OR role IS NOT NULL),
  CONSTRAINT external_must_not_have_role
    CHECK (user_type != 'external' OR role IS NULL)
);

-- ============================================================
-- 4. set_updated_at() — shared trigger function (created once here;
-- each module adds its own trigger on each new table)
-- ============================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 5. RLS — organizations
-- Internal users only; each org sees only itself.
-- Externals never access this table.
-- ============================================================
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org_internal_select"
  ON organizations FOR SELECT
  USING (
    id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- 6. RLS — profiles
-- SELECT: any internal sees all internal profiles of the org;
--         admin_master also sees external profiles.
-- UPDATE: admin_master can update any profile of the org;
--         any internal can update their own profile.
-- INSERT / DELETE: service role only (no user-level policies).
-- ============================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_internal_select"
  ON profiles FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND (
      user_type = 'internal'
      OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
    )
  );

CREATE POLICY "profiles_internal_update"
  ON profiles FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
      OR id = auth.uid()
    )
  );

-- ============================================================
-- 7. RLS — audit_logs
-- Internal read-only; INSERT via service role only.
-- ============================================================
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_logs_internal_select"
  ON audit_logs FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- SEED: create the Brambilla Digital organization
-- Run this ONCE after the migration to create the initial org.
-- Copy the returned UUID — it becomes your organization_id.
-- ============================================================
-- INSERT INTO organizations (name, slug)
-- VALUES ('Brambilla Digital', 'brambilla-digital')
-- RETURNING id;
```

- [ ] **Step 3: Run the migration in Supabase**

Option A (Supabase CLI — recommended):
```bash
npx supabase db push --db-url "$SUPABASE_DB_URL"
```

Option B (Dashboard SQL Editor):
Open Supabase Dashboard → SQL Editor → paste the migration file content → Run.

Expected: no errors; three new tables visible in Table Editor.

- [ ] **Step 4: Seed the organization**

In the Supabase Dashboard SQL Editor, run:
```sql
INSERT INTO organizations (name, slug)
VALUES ('Brambilla Digital', 'brambilla-digital')
RETURNING id;
```

Copy the returned UUID — this is your `organization_id`. You will need it in the next step to create the first `admin_master` user.

- [ ] **Step 5: Create the first admin_master user via Supabase Dashboard**

Supabase Dashboard → Authentication → Users → Add user (or "Invite user").

After creating the user, run in SQL Editor:
```sql
-- Replace the UUIDs with real values
UPDATE auth.users
SET raw_app_meta_data = raw_app_meta_data || jsonb_build_object(
  'user_type', 'internal',
  'organization_id', '<organization_id_from_step_4>',
  'role', 'admin_master'
)
WHERE email = '<admin_email>';

-- Create the profile row
INSERT INTO profiles (id, organization_id, user_type, role, full_name)
SELECT id, '<organization_id_from_step_4>', 'internal', 'admin_master', '<your_name>'
FROM auth.users
WHERE email = '<admin_email>';
```

- [ ] **Step 6: Verify RLS in Supabase**

In SQL Editor, test that the policies are correct:
```sql
-- Should return the org row when queried as an internal user via the API
-- (RLS runs as the authenticated user — verify via the app after login)
SELECT * FROM organizations;   -- should return 1 row
SELECT * FROM profiles;        -- should return 1 row (the admin)
SELECT * FROM audit_logs;      -- should return 0 rows
```

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/
git commit -m "feat: Module 1 database migration — organizations, profiles, audit_logs + RLS"
```

---

## Task 4: Middleware + Auth Callback Route

**Files:**
- Create: `src/middleware.ts`
- Create: `src/app/auth/callback/route.ts`

**Interfaces:**
- Consumes: `updateSession()` from `@/lib/supabase/middleware`, `AppMetadata` from `@/types/database`
- Produces: all routes protected by user_type; invite links redirect through `/auth/callback`

- [ ] **Step 1: Create `src/middleware.ts`**

```typescript
import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import type { AppMetadata } from '@/types/database'

// Routes accessible without authentication
const PUBLIC_PREFIXES = ['/login', '/invite', '/auth/callback']

// Routes that require user_type = 'internal'
const INTERNAL_PREFIXES = [
  '/dashboard', '/clientes', '/crm', '/tarefas',
  '/criativos', '/relatorios', '/admin',
]

// Routes that require user_type = 'external'
const EXTERNAL_PREFIXES = ['/pipeline', '/leads']

function matchesPrefix(pathname: string, prefixes: string[]) {
  return prefixes.some(p => pathname.startsWith(p))
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const { supabaseResponse, user } = await updateSession(request)

  // 1. Public routes — no auth needed
  if (matchesPrefix(pathname, PUBLIC_PREFIXES)) {
    if (user) {
      // Redirect already-authenticated users away from /login
      if (pathname.startsWith('/login')) {
        const metadata = user.app_metadata as AppMetadata
        const url = request.nextUrl.clone()
        url.pathname = metadata.user_type === 'external' ? '/pipeline' : '/dashboard'
        return NextResponse.redirect(url)
      }
    }
    return supabaseResponse
  }

  // 2. Unauthenticated — redirect to login
  if (!user) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  const metadata = user.app_metadata as AppMetadata

  // 3. External user trying to access internal routes
  if (matchesPrefix(pathname, INTERNAL_PREFIXES) && metadata.user_type !== 'internal') {
    const url = request.nextUrl.clone()
    url.pathname = '/pipeline'
    return NextResponse.redirect(url)
  }

  // 4. Internal user trying to access external routes
  if (matchesPrefix(pathname, EXTERNAL_PREFIXES) && metadata.user_type !== 'external') {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
```

- [ ] **Step 2: Create `src/app/auth/callback/route.ts`**

```typescript
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

// Handles Supabase auth code exchange for:
// - invite link clicks (email → set password → this route → dashboard)
// - magic links / OAuth (future modules)
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')

  if (code) {
    const cookieStore = await cookies()
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll()
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          },
        },
      }
    )

    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      // Middleware will redirect to the correct route group after session is established
      return NextResponse.redirect(`${origin}/dashboard`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`)
}
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npm run type-check
```

Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add src/middleware.ts src/app/auth/callback/
git commit -m "feat: route protection middleware and auth callback route"
```

---

## Task 5: Login Page

**Files:**
- Create: `src/app/(auth)/login/page.tsx`
- Create: `src/components/auth/LoginForm.tsx`

**Interfaces:**
- Consumes: `createClient()` from `@/lib/supabase/client`, `AppMetadata` from `@/types/database`
- Produces: `/login` page with email+password form; redirects to `/dashboard` (internal) or `/pipeline` (external) on success

- [ ] **Step 1: Create `src/app/(auth)/login/page.tsx`**

```typescript
import { LoginForm } from '@/components/auth/LoginForm'

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold text-center mb-2 text-gray-900">
          Brambilla Digital
        </h1>
        <p className="text-center text-sm text-gray-500 mb-8">
          Sistema Operacional
        </p>
        <LoginForm />
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Create `src/components/auth/LoginForm.tsx`**

```typescript
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { AppMetadata } from '@/types/database'

export function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const supabase = createClient()
    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (authError || !data.user) {
      setError('Email ou senha incorretos.')
      setLoading(false)
      return
    }

    const metadata = data.user.app_metadata as AppMetadata
    router.push(metadata.user_type === 'external' ? '/pipeline' : '/dashboard')
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 space-y-4"
    >
      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          {error}
        </p>
      )}

      <div>
        <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
          Email
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
          autoComplete="email"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
          Senha
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
          autoComplete="current-password"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg py-2 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? 'Entrando...' : 'Entrar'}
      </button>
    </form>
  )
}
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npm run type-check
```

Expected: 0 errors.

- [ ] **Step 4: Manual test — login page renders**

```bash
npm run dev
```

Open http://localhost:3000 → should redirect to `/login` → page renders with the form. Do not log in yet (no internal layout exists). Ctrl+C to stop.

- [ ] **Step 5: Commit**

```bash
git add src/app/\(auth\)/ src/components/auth/
git commit -m "feat: login page with email/password form"
```

---

## Task 6: Internal Layout + Dashboard Stub

**Files:**
- Create: `src/app/(internal)/layout.tsx`
- Create: `src/app/(internal)/dashboard/page.tsx`
- Create: `src/components/internal/Sidebar.tsx`

**Interfaces:**
- Consumes: `createClient()` from `@/lib/supabase/server`, `AppMetadata` + `UserRole` from `@/types/database`
- Produces: all `(internal)` routes wrapped with sidebar; dashboard at `/dashboard`

- [ ] **Step 1: Create `src/components/internal/Sidebar.tsx`**

```typescript
import Link from 'next/link'
import type { UserRole } from '@/types/database'

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/clientes', label: 'Clientes' },
  { href: '/crm', label: 'CRM' },
  { href: '/tarefas', label: 'Tarefas' },
  { href: '/criativos', label: 'Criativos' },
  { href: '/relatorios', label: 'Relatórios' },
]

export function Sidebar({ role }: { role?: UserRole }) {
  return (
    <aside className="w-56 bg-gray-900 text-white flex flex-col shrink-0">
      <div className="p-5 border-b border-gray-700">
        <span className="font-bold text-sm tracking-wide">Brambilla Digital</span>
      </div>
      <nav className="flex-1 p-3 space-y-0.5">
        {NAV_ITEMS.map(item => (
          <Link
            key={item.href}
            href={item.href}
            className="block px-3 py-2 rounded-md text-sm text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
          >
            {item.label}
          </Link>
        ))}
        {role === 'admin_master' && (
          <Link
            href="/admin"
            className="block px-3 py-2 rounded-md text-sm text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
          >
            Admin
          </Link>
        )}
      </nav>
    </aside>
  )
}
```

- [ ] **Step 2: Create `src/app/(internal)/layout.tsx`**

```typescript
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Sidebar } from '@/components/internal/Sidebar'
import type { AppMetadata } from '@/types/database'

export default async function InternalLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/pipeline')

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar role={metadata.role} />
      <main className="flex-1 overflow-y-auto p-6 bg-gray-50">{children}</main>
    </div>
  )
}
```

- [ ] **Step 3: Create `src/app/(internal)/dashboard/page.tsx`**

```typescript
export default function DashboardPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
      <p className="text-gray-500 mt-2 text-sm">
        Módulo 2+ — em construção.
      </p>
    </div>
  )
}
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
npm run type-check
```

Expected: 0 errors.

- [ ] **Step 5: Manual test — full login flow**

```bash
npm run dev
```

1. Open http://localhost:3000/login
2. Log in with the `admin_master` credentials created in Task 3 Step 5
3. Expected: redirect to `/dashboard`, sidebar visible with "Admin" link
4. Ctrl+C to stop.

- [ ] **Step 6: Commit**

```bash
git add src/app/\(internal\)/ src/components/internal/
git commit -m "feat: internal layout with sidebar and dashboard stub"
```

---

## Task 7: Admin Server Actions

> All privileged operations (invite, role change, delete) use the service-role client. Only `admin_master` can call these actions — enforced server-side in `getActorContext()`.

**Files:**
- Create: `src/app/(internal)/admin/actions.ts`

**Interfaces:**
- Consumes: `createClient()` from `@/lib/supabase/server`, `createAdminClient()` from `@/lib/supabase/admin`, `writeAuditLog()` from `@/lib/audit`, `UserRole` + `AppMetadata` from `@/types/database`
- Produces: `inviteUser(formData)`, `updateUserRole(userId, newRole)`, `deleteUser(userId)` — all Server Actions callable from client components

- [ ] **Step 1: Create `src/app/(internal)/admin/actions.ts`**

```typescript
'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { writeAuditLog } from '@/lib/audit'
import type { UserRole, AppMetadata } from '@/types/database'

// Validates that the calling user is an authenticated admin_master.
// Throws if not — Server Actions that call this are admin-only.
async function getActorContext() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal' || metadata.role !== 'admin_master') {
    throw new Error('Acesso negado')
  }

  return {
    actorId: user.id,
    organizationId: metadata.organization_id,
  }
}

// Invite a new internal team member.
// Creates the auth user (sends invite email), sets app_metadata, creates profile row.
export async function inviteUser(formData: FormData) {
  const email = formData.get('email') as string
  const role = formData.get('role') as UserRole
  const fullName = (formData.get('full_name') as string) || null

  if (!email || !role) throw new Error('Email e papel são obrigatórios')

  const { actorId, organizationId } = await getActorContext()
  const admin = createAdminClient()

  // Send invite email via Supabase Auth
  const { data: inviteData, error: inviteError } =
    await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`,
    })
  if (inviteError) throw new Error(inviteError.message)

  const userId = inviteData.user.id

  // Set app_metadata — must be service role; never done from client
  await admin.auth.admin.updateUserById(userId, {
    app_metadata: {
      user_type: 'internal',
      organization_id: organizationId,
      role,
    },
  })

  // Create profile row
  const { error: profileError } = await admin.from('profiles').insert({
    id: userId,
    organization_id: organizationId,
    user_type: 'internal',
    role,
    full_name: fullName,
  })
  if (profileError) throw new Error(profileError.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'profiles',
    record_id: userId,
    diff: { email, role, full_name: fullName },
  })

  revalidatePath('/admin')
}

// Change an internal user's role and invalidate their current session.
// The user is forced to re-login so their JWT reflects the new role.
export async function updateUserRole(userId: string, newRole: UserRole) {
  const { actorId, organizationId } = await getActorContext()
  const admin = createAdminClient()

  // Capture current role for audit diff
  const { data: currentProfile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .single()

  // Update app_metadata with new role
  await admin.auth.admin.updateUserById(userId, {
    app_metadata: { role: newRole },
  })

  // Update profile row
  await admin.from('profiles').update({ role: newRole }).eq('id', userId)

  // Invalidate all active sessions — forces re-login with new token
  await admin.auth.admin.signOut(userId, 'global')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'profiles',
    record_id: userId,
    diff: { role: { from: currentProfile?.role, to: newRole } },
  })

  revalidatePath('/admin')
}

// Delete an internal user permanently.
// auth.admin.deleteUser removes the auth.users row → CASCADE deletes profiles row.
export async function deleteUser(userId: string) {
  const { actorId, organizationId } = await getActorContext()
  const admin = createAdminClient()

  // Capture profile before deletion for audit record
  const { data: profile } = await admin
    .from('profiles')
    .select('role, full_name')
    .eq('id', userId)
    .single()

  // Delete auth user — ON DELETE CASCADE removes the profiles row
  const { error } = await admin.auth.admin.deleteUser(userId)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'profiles',
    record_id: userId,
    diff: { deleted: profile },
  })

  revalidatePath('/admin')
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npm run type-check
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/\(internal\)/admin/actions.ts
git commit -m "feat: admin Server Actions — invite, updateRole, deleteUser with audit logs"
```

---

## Task 8: Admin UI

**Files:**
- Create: `src/app/(internal)/admin/page.tsx`
- Create: `src/components/admin/UserRow.tsx`
- Create: `src/components/admin/InviteForm.tsx`

**Interfaces:**
- Consumes: `inviteUser`, `updateUserRole`, `deleteUser` from `./actions`; `createClient()` from `@/lib/supabase/server`; `Profile` + `UserRole` + `AppMetadata` from `@/types/database`
- Produces: `/admin` page with team list, inline role selector, delete button, and invite form (admin_master only)

- [ ] **Step 1: Create `src/components/admin/UserRow.tsx`**

```typescript
'use client'

import { useState, useTransition } from 'react'
import { updateUserRole, deleteUser } from '@/app/(internal)/admin/actions'
import type { Profile, UserRole } from '@/types/database'

const ROLES: { value: UserRole; label: string }[] = [
  { value: 'admin_master', label: 'Admin Master' },
  { value: 'gestor', label: 'Gestor' },
  { value: 'sdr', label: 'SDR' },
  { value: 'designer', label: 'Designer' },
  { value: 'editor', label: 'Editor' },
]

export function UserRow({
  profile,
  currentUserId,
}: {
  profile: Profile
  currentUserId: string
}) {
  const isSelf = profile.id === currentUserId
  const [isPending, startTransition] = useTransition()

  function handleRoleChange(newRole: UserRole) {
    if (newRole === profile.role) return
    startTransition(() => updateUserRole(profile.id, newRole))
  }

  function handleDelete() {
    if (!confirm(`Remover ${profile.full_name ?? 'este usuário'}? Esta ação não pode ser desfeita.`)) return
    startTransition(() => deleteUser(profile.id))
  }

  return (
    <tr className="hover:bg-gray-50 transition-colors">
      <td className="px-4 py-3 text-sm text-gray-900">
        {profile.full_name ?? <span className="text-gray-400 italic">sem nome</span>}
        {isSelf && (
          <span className="ml-2 text-xs text-indigo-600 font-medium">(você)</span>
        )}
      </td>
      <td className="px-4 py-3">
        <select
          value={profile.role ?? ''}
          onChange={e => handleRoleChange(e.target.value as UserRole)}
          disabled={isPending || isSelf}
          className="text-sm border border-gray-300 rounded px-2 py-1 bg-white disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {ROLES.map(r => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </td>
      <td className="px-4 py-3 text-right">
        <button
          onClick={handleDelete}
          disabled={isPending || isSelf}
          className="text-sm text-red-600 hover:text-red-800 hover:underline disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isPending ? 'Removendo...' : 'Remover'}
        </button>
      </td>
    </tr>
  )
}
```

- [ ] **Step 2: Create `src/components/admin/InviteForm.tsx`**

```typescript
'use client'

import { useState, useTransition } from 'react'
import { inviteUser } from '@/app/(internal)/admin/actions'
import type { UserRole } from '@/types/database'

const INVITE_ROLES: { value: UserRole; label: string }[] = [
  { value: 'gestor', label: 'Gestor' },
  { value: 'sdr', label: 'SDR' },
  { value: 'designer', label: 'Designer' },
  { value: 'editor', label: 'Editor' },
  { value: 'admin_master', label: 'Admin Master' },
]

export function InviteForm() {
  const [isPending, startTransition] = useTransition()
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    setError(null)
    setSuccess(false)

    startTransition(async () => {
      try {
        await inviteUser(formData)
        setSuccess(true)
        ;(e.target as HTMLFormElement).reset()
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {success && (
        <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">
          Convite enviado com sucesso!
        </p>
      )}
      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          {error}
        </p>
      )}

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nome</label>
          <input
            name="full_name"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="João Silva"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Email <span className="text-red-500">*</span>
          </label>
          <input
            name="email"
            type="email"
            required
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="joao@brambilla.com"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Papel <span className="text-red-500">*</span>
          </label>
          <select
            name="role"
            required
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
          >
            <option value="">Selecionar...</option>
            {INVITE_ROLES.map(r => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50"
      >
        {isPending ? 'Enviando convite...' : 'Enviar convite'}
      </button>
    </form>
  )
}
```

- [ ] **Step 3: Create `src/app/(internal)/admin/page.tsx`**

```typescript
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { UserRow } from '@/components/admin/UserRow'
import { InviteForm } from '@/components/admin/InviteForm'
import type { AppMetadata, Profile } from '@/types/database'

export default async function AdminPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.role !== 'admin_master') redirect('/dashboard')

  const { data: profiles } = await supabase
    .from('profiles')
    .select('*')
    .eq('organization_id', metadata.organization_id)
    .eq('user_type', 'internal')
    .order('full_name')

  return (
    <div className="max-w-4xl space-y-8">
      <h1 className="text-2xl font-bold text-gray-900">Equipe</h1>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Nome
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Papel
              </th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {profiles?.map(profile => (
              <UserRow
                key={profile.id}
                profile={profile as Profile}
                currentUserId={user.id}
              />
            ))}
            {(!profiles || profiles.length === 0) && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-sm text-gray-400">
                  Nenhum membro encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Convidar membro</h2>
        <InviteForm />
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
npm run type-check
```

Expected: 0 errors.

- [ ] **Step 5: Manual test — end-to-end admin flow**

```bash
npm run dev
```

1. Log in as `admin_master` → navigate to `/admin`
2. Verify your own user row appears with your name and role
3. Your own row: role selector and delete button should be disabled (isSelf = true)
4. Send an invite: fill in email + role → click "Enviar convite"
   - Expected: "Convite enviado com sucesso!" message
   - Expected: invite email received by the invited address
   - Expected: new user row appears in the list after page reload
5. Change an invited user's role via the dropdown
   - Expected: the role updates without page refresh
   - Expected: if the changed user was logged in, their session is invalidated
6. Delete an invited test user
   - Expected: confirmation dialog appears
   - Expected: row disappears from the list

- [ ] **Step 6: Commit**

```bash
git add src/app/\(internal\)/admin/ src/components/admin/
git commit -m "feat: admin UI — user list, invite, role change, delete"
```

---

## Self-Review Checklist (completed inline)

**Spec coverage:**
- ✅ `organizations`, `profiles`, `audit_logs` tables created with correct DDL
- ✅ `set_updated_at()` function created; triggers on `organizations` and `profiles`
- ✅ RLS enabled on all three Module 1 tables; correct policies per spec
- ✅ `profiles.client_id` intentionally absent — deferred to Module 2 ALTER
- ✅ Circular FK noted: `audit_logs.actor_id` has no FK (spec says `REFERENCES profiles(id)` but audit records must outlive actors — omitting the FK is the correct call; R10 only specifies the trigger function, not audit FK)
- ✅ Service-role client used exclusively in Server Actions; never in client components
- ✅ `auth.admin.signOut(userId, 'global')` called on role change — R1 satisfied
- ✅ Auth callback route handles invite link PKCE exchange
- ✅ Middleware blocks external users from internal routes and vice versa
- ✅ `admin_master` guard enforced server-side in `getActorContext()`
- ✅ Audit log written for every privileged operation (invite, role change, delete)
- ✅ `NEXT_PUBLIC_SITE_URL` env var documented — required for invite redirect

**Type consistency:**
- `UserRole`, `AppMetadata`, `Profile` defined in `src/types/database.ts` — used consistently in actions, layout, components
- `createAdminClient()` imported only in `admin.ts` and `audit.ts` — never in client-side code
- `revalidatePath('/admin')` called after every mutation in `actions.ts`

**No placeholders:** all steps contain complete code.
