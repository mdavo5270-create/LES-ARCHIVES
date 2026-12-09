/**
 * Tests d'accessibilité statiques (WCAG-oriented) — sans navigateur.
 * Vérifie les patterns critiques dans le code source public.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd());
let failed = 0;
let passed = 0;

function ok(msg) {
  passed++;
  console.log(`  ✓ ${msg}`);
}
function fail(msg) {
  failed++;
  console.error(`  ✗ ${msg}`);
}

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

console.log("\n=== LES ARCHIVES — tests a11y / modernité ===\n");

// 1. lang=fr
{
  const layout = read("src/app/layout.tsx");
  if (layout.includes('lang="fr"')) ok('html lang="fr"');
  else fail('html lang="fr" manquant');
  if (layout.includes("skip-link") || layout.includes("contenu-principal"))
    ok("Lien Aller au contenu présent");
  else fail("Skip link manquant dans layout");
  if (layout.includes("viewport") || layout.includes("Viewport"))
    ok("Viewport exporté (mobile moderne)");
  else fail("Viewport manquant");
}

// 2. main landmark
{
  const pub = read("src/app/(public)/layout.tsx");
  if (pub.includes('id="contenu-principal"')) ok('main id="contenu-principal"');
  else fail("main id contenu-principal manquant");
  if (pub.includes("<main")) ok("Balise <main> publique");
  else fail("<main> manquant");
}

// 3. Header a11y
{
  const header = read("src/components/Header.tsx");
  if (header.includes("aria-expanded")) ok("Menu mobile aria-expanded");
  else fail("aria-expanded manquant");
  if (header.includes("aria-label")) ok("aria-label sur navigation / logo");
  else fail("aria-label manquant dans Header");
  if (header.includes("Escape")) ok("Fermeture menu au Escape");
  else fail("Escape non géré sur menu mobile");
}

// 4. Focus styles
{
  const css = read("src/app/globals.css");
  if (css.includes(":focus-visible")) ok("Styles :focus-visible (WCAG 2.4.7)");
  else fail(":focus-visible manquant");
  if (css.includes("prefers-reduced-motion")) ok("prefers-reduced-motion respecté");
  else fail("prefers-reduced-motion manquant");
  if (css.includes("min-h-[44px]") || css.includes("min-h-[44px]"))
    ok("Cibles tactiles ≥ 44px sur boutons");
  else fail("min-height 44px manquant sur boutons");
  if (css.includes(".skip-link")) ok("Classe .skip-link");
  else fail(".skip-link CSS manquant");
}

// 5. Forms connexion
{
  const conn = read("src/app/(public)/connexion/page.tsx");
  if (conn.includes("htmlFor") || conn.includes("htmlFor="))
    ok("Labels liés (htmlFor) sur connexion");
  else fail("htmlFor manquant sur connexion");
  if (conn.includes("aria-live")) ok("aria-live pour erreurs");
  else fail("aria-live manquant");
  if (conn.includes("autoComplete")) ok("autoComplete navigateur");
  else fail("autoComplete manquant");
}

// 6. Footer semantic
{
  const footer = read("src/components/Footer.tsx");
  if (footer.includes("<footer")) ok("Balise <footer>");
  else fail("<footer> manquant");
}

// 7. Public homepage clarity
{
  const home = read("src/app/(public)/page.tsx");
  if (home.includes("Comment ça marche")) ok("Parcours expliqué sur l'accueil");
  else fail("Section comment ça marche absente");
  if (home.includes("Questions fréquentes")) ok("FAQ présente");
  else fail("FAQ absente");
}


// 8. Admin shell a11y
{
  const shell = read("src/components/admin/AdminShell.tsx");
  if (shell.includes('id="contenu-principal"')) ok('Admin main id="contenu-principal"');
  else fail('contenu-principal manquant');
  if (shell.includes("aria-current")) ok("aria-current sur liens actifs admin");
  else fail("aria-current manquant AdminShell");
  if (shell.includes("aria-modal") || shell.includes('role="dialog"'))
    ok("Drawer mobile admin dialog/modal");
  else fail("dialog mobile admin manquant");
  if (shell.includes("Escape")) ok("Escape ferme le menu admin");
  else fail("Escape admin manquant");
  if (shell.includes("aria-expanded")) ok("aria-expanded menu admin");
  else fail("aria-expanded admin manquant");
}

// 9. Admin login
{
  const login = read("src/app/vault-9k4m7x2p8q3z/connexion/page.tsx");
  if (login.includes("htmlFor") || login.includes("htmlFor="))
    ok("Labels liés connexion admin");
  else fail("htmlFor admin login manquant");
  if (login.includes("aria-live")) ok("aria-live erreurs admin login");
  else fail("aria-live admin login manquant");
}

console.log(`\nRésultat : ${passed} OK, ${failed} échec(s)\n`);
process.exit(failed > 0 ? 1 : 0);
