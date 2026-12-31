import localFont from "next/font/local";
import RuggieroHero from "./ruggiero/ruggiero-hero";
import styles from "./page.module.css";

const initialsFont = localFont({
  src: "./fonts/JeremyInitials-Regular.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
});

export default function Home() {
  return (
    <>
      <RuggieroHero />
      <span className={`${styles.initials} ${initialsFont.className}`}>RO</span>
    </>
  );
}
