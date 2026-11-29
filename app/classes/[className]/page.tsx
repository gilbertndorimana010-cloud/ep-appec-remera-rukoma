import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "../classes.module.css";

const classes = [
  "p1a", "p1b", "p2a", "p2b", "p3a", "p3b", "p4a",
  "p4b", "p5a", "p5b", "p5c", "p6a", "p6b", "p6c",
];

export default async function ClassPage({
  params,
}: {
  params: Promise<{ className: string }>;
}) {
  const { className } = await params;
  const selectedClass = className.toLowerCase();

  if (!classes.includes(selectedClass)) notFound();

  const displayName = selectedClass.toUpperCase();
  const level = `Primary ${displayName.substring(1, 2)}`;

  return (
    <main className={styles.page}>
      <div className={styles.topbar}>
        <Link href="/" className={styles.brand}>
          <span className={styles.logo}>EP</span>
          <span>EP APPEC <small>Remera Rukoma E-Learning</small></span>
        </Link>
        <Link href="/login" className={styles.login}>Learner Login →</Link>
      </div>

      <section className={styles.classHero}>
        <Link href="/classes" className={styles.back}>← All Classes</Link>
        <span className={styles.classIcon}>🎓</span>
        <span className={styles.eyebrow}>EP APPEC REMERA RUKOMA</span>
        <h1>{displayName}</h1>
        <p>{level} · Your class learning space</p>
        <p className={styles.welcome}>
          Welcome to {displayName}. Sign in with your learner account to access
          the courses, lessons, books, assessments and results assigned to your class.
        </p>
        <Link href="/login" className={styles.primaryButton}>
          Enter Your Learning Space →
        </Link>
      </section>

      <section className={styles.directory}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>YOUR LEARNING JOURNEY</span>
            <h2>What you can access</h2>
          </div>
        </div>
        <div className={styles.featureGrid}>
          <div className={styles.feature}>
            <span>📚</span>
            <h3>Learning Materials</h3>
            <p>Books and educational resources for your class.</p>
          </div>
          <div className={styles.feature}>
            <span>📝</span>
            <h3>Courses & Lessons</h3>
            <p>Study lessons and learning activities.</p>
          </div>
          <div className={styles.feature}>
            <span>🏆</span>
            <h3>Assessments</h3>
            <p>Complete quizzes and receive feedback.</p>
          </div>
          <div className={styles.feature}>
            <span>📈</span>
            <h3>My Performance</h3>
            <p>Follow your scores and learning progress.</p>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <strong>EP APPEC Remera Rukoma</strong>
        <span>Learning together, growing together.</span>
        <Link href="/classes">Explore other classes</Link>
      </footer>
    </main>
  );
}
