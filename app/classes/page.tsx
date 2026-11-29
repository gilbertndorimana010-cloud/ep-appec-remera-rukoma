import Link from "next/link";
import styles from "./classes.module.css";

const classes = [
  { name: "P1A", level: "Primary 1", color: "#2563eb", icon: "🌱" },
  { name: "P1B", level: "Primary 1", color: "#2563eb", icon: "🌱" },
  { name: "P2A", level: "Primary 2", color: "#0891b2", icon: "📘" },
  { name: "P2B", level: "Primary 2", color: "#0891b2", icon: "📘" },
  { name: "P3A", level: "Primary 3", color: "#059669", icon: "✏️" },
  { name: "P3B", level: "Primary 3", color: "#059669", icon: "✏️" },
  { name: "P4A", level: "Primary 4", color: "#7c3aed", icon: "📚" },
  { name: "P4B", level: "Primary 4", color: "#7c3aed", icon: "📚" },
  { name: "P5A", level: "Primary 5", color: "#d97706", icon: "🎓" },
  { name: "P5B", level: "Primary 5", color: "#d97706", icon: "🎓" },
  { name: "P5C", level: "Primary 5", color: "#d97706", icon: "🎓" },
  { name: "P6A", level: "Primary 6", color: "#db2777", icon: "🏆" },
  { name: "P6B", level: "Primary 6", color: "#db2777", icon: "🏆" },
  { name: "P6C", level: "Primary 6", color: "#db2777", icon: "🏆" },
];

export default function ClassesPage() {
  return (
    <main className={styles.page}>
      <div className={styles.topbar}>
        <Link href="/" className={styles.brand}>
          <span className={styles.logo}>EP</span>
          <span>EP APPEC <small>REmera Rukoma E-Learning</small></span>
        </Link>
        <Link href="/login" className={styles.login}>Learner Login →</Link>
      </div>

      <section className={styles.hero}>
        <span className={styles.eyebrow}>EP APPEC REMERA RUKOMA</span>
        <h1>Choose Your <span>Learning Class</span></h1>
        <p>
          Welcome! Select your class group to find your learning space,
          educational resources and school activities.
        </p>
        <div className={styles.heroStats}>
          <div><strong>6</strong><span>Primary Levels</span></div>
          <div><strong>14</strong><span>Class Groups</span></div>
          <div><strong>1</strong><span>Learning Community</span></div>
        </div>
      </section>

      <section className={styles.directory}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>CLASS DIRECTORY</span>
            <h2>Explore Our Classes</h2>
          </div>
          <span className={styles.count}>14 class groups</span>
        </div>

        <div className={styles.grid}>
          {classes.map((item) => (
            <Link
              key={item.name}
              href={`/classes/${item.name.toLowerCase()}`}
              className={styles.card}
              style={{ "--accent": item.color } as React.CSSProperties}
            >
              <div className={styles.cardTop}>
                <span className={styles.icon}>{item.icon}</span>
                <span className={styles.arrow}>↗</span>
              </div>
              <span className={styles.level}>{item.level}</span>
              <h3>{item.name}</h3>
              <span className={styles.open}>Open class <span>→</span></span>
            </Link>
          ))}
        </div>
      </section>

      <footer className={styles.footer}>
        <strong>EP APPEC Remera Rukoma</strong>
        <span>Learning together, growing together.</span>
        <Link href="/">Back to homepage</Link>
      </footer>
    </main>
  );
}
