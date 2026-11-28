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
    blurb:
      "Builds the financial infrastructure for AI compute — a market to buy, sell, and trade GPU capacity.",
    group: "GPU Deployments",
    roles: [
      {
        title: "Forward Deployed Engineer",
        description:
          "Works with customers to deploy and operate GPU infrastructure.",
      },
      {
        title: "GPU Engineer",
        description: "Designs and operates the systems that run GPU compute.",
      },
    ],
  },
  {
    name: "Mecka",
    blurb:
      "Builds the data and deployment layer for physical AI, helping robots learn from the real world and deploy into commercial settings.",
    group: null,
    roles: [
      {
        title: "Special Projects Lead",
        description:
          "Owns high-priority initiatives from definition through launch and delivery.",
      },
      {
        title: "Sales Development Representative",
        description:
          "Finds and qualifies new opportunities at the top of the sales funnel.",
      },
    ],
  },
] as const;

export default function OpportunitiesPage() {
  return (
    <div className={`${styles.page} ${newsreader.className}`}>
      <a href="/" className={styles.home}>
        ← home
      </a>

      <div className={styles.layout}>
        <header className={styles.side}>
          <h1 className={styles.headline}>Opportunities</h1>
        </header>

        <main className={styles.main}>
          {COMPANIES.map((company) => (
            <section key={company.name} className={styles.company}>
              <h2 className={styles.companyName}>{company.name}</h2>
              <p className={styles.blurb}>{company.blurb}</p>
              {company.group ? (
                <p className={styles.group}>{company.group}</p>
              ) : null}
              <ul className={styles.roles}>
                {company.roles.map((role) => (
                  <li key={role.title} className={styles.role}>
                    <p className={styles.roleTitle}>{role.title}</p>
                    <p className={styles.roleDesc}>{role.description}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </main>
      </div>
    </div>
  );
}
