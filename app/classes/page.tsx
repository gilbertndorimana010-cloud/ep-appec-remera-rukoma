import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import styles from "./classes.module.css";

export const dynamic = "force-dynamic";

const classes = [
  { name: "P1A", level: "Primary 1", color: "#2563eb", icon: "👧🏽" },
  { name: "P1B", level: "Primary 1", color: "#2563eb", icon: "👦🏽" },
  { name: "P2A", level: "Primary 2", color: "#0891b2", icon: "🧒🏽" },
  { name: "P2B", level: "Primary 2", color: "#0891b2", icon: "👧🏽" },
  { name: "P3A", level: "Primary 3", color: "#059669", icon: "👦🏽" },
  { name: "P3B", level: "Primary 3", color: "#059669", icon: "🧒🏽" },
  { name: "P4A", level: "Primary 4", color: "#7c3aed", icon: "👩🏽‍🎓" },
  { name: "P4B", level: "Primary 4", color: "#7c3aed", icon: "👨🏽‍🎓" },
  { name: "P5A", level: "Primary 5", color: "#d97706", icon: "👩🏽‍🎓" },
  { name: "P5B", level: "Primary 5", color: "#d97706", icon: "👨🏽‍🎓" },
  { name: "P5C", level: "Primary 5", color: "#d97706", icon: "🧑🏽‍🎓" },
  { name: "P6A", level: "Primary 6", color: "#db2777", icon: "👩🏽‍🎓" },
  { name: "P6B", level: "Primary 6", color: "#db2777", icon: "👨🏽‍🎓" },
  { name: "P6C", level: "Primary 6", color: "#db2777", icon: "🧑🏽‍🎓" },
];

type ClassTeacher = {
  full_name: string;
  phone: string;
};

export default async function ClassesPage() {
  const teacherByClass: Record<string, ClassTeacher> = {};

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (url && key) {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await supabase
      .from("class_teacher_assignments")
      .select("class_name,teachers(full_name,phone)")
      .eq("academic_year", "2026/2027");

    if (error) {
      console.error("Unable to load public class teacher contacts:", error.message);
    } else {
      for (const row of data || []) {
        const related = row.teachers;
        const teacher = Array.isArray(related) ? related[0] : related;

        if (teacher?.full_name && teacher?.phone) {
          teacherByClass[row.class_name] = {
            full_name: teacher.full_name,
            phone: teacher.phone,
          };
        }
      }
    }
  }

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
          {classes.map((item) => {
            const teacher = teacherByClass[item.name];
            const phone = teacher?.phone.replace(/\D/g, "") || "";

            return (
              <article
                key={item.name}
                className={styles.card}
                style={{ "--accent": item.color } as React.CSSProperties}
              >
                <div className={styles.cardTop}>
                  <span className={styles.icon} aria-hidden="true">{item.icon}</span>
                  <span className={styles.arrow}>↗</span>
                </div>

                <span className={styles.level}>{item.level}</span>
                <h3>{item.name}</h3>

                {teacher ? (
                  <div className={styles.teacherInfo}>
                    <span className={styles.teacherLabel}>Main Class Teacher</span>
                    <strong className={styles.teacherName}>{teacher.full_name}</strong>
                    <a className={styles.teacherPhone} href={`tel:+${phone}`}>
                      {`+${phone}`}
                    </a>
                    <div className={styles.contactActions}>
                      <a className={styles.callButton} href={`tel:+${phone}`}>
                        ☎ Call
                      </a>
                      <a
                        className={styles.whatsappButton}
                        href={`https://wa.me/${phone}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        WhatsApp
                      </a>
                    </div>
                  </div>
                ) : (
                  <p className={styles.teacherUnavailable}>
                    Teacher contact unavailable
                  </p>
                )}

                <Link
                  href={`/classes/${item.name.toLowerCase()}`}
                  className={styles.open}
                >
                  Open class <span>→</span>
                </Link>
              </article>
            );
          })}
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
