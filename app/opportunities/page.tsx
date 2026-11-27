import type { Metadata } from "next";
import { Newsreader } from "next/font/google";
import styles from "./opportunities.module.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Opportunities · Jeremy Ro",
  description: "Open roles currently being sourced.",
};

const COMPANIES = [
  {
    name: "Ornn",
    group: "GPU Deployments",
    roles: ["Forward Deployed Engineer", "GPU Engineer"],
  },
  {
    name: "Mecka",
    group: null,
    roles: ["Special Projects Lead", "Sales Development Representative"],
  },
] as const;

const ORNAMENT = `  +
 / \\
+   +
 \\ /
  +`;

export default function OpportunitiesPage() {
  return (
    <div className={`${styles.page} ${newsreader.className}`}>
      <a href="/" className={styles.home}>
        ← home
      </a>

      <div className={styles.layout}>
        <header className={styles.side}>
          <h1 className={styles.headline}>Opportunities</h1>
          <pre className={styles.ornament} aria-hidden="true">{ORNAMENT}</pre>
        </header>

        <main className={styles.main}>
          {COMPANIES.map((company) => (
            <section key={company.name} className={styles.company}>
              <h2 className={styles.companyName}>{company.name}</h2>
              {company.group ? (
                <p className={styles.group}>{company.group}</p>
              ) : null}
              <ul className={styles.roles}>
                {company.roles.map((role) => (
                  <li key={role}>{role}</li>
                ))}
              </ul>
            </section>
          ))}
        </main>
      </div>
    </div>
  );
}
