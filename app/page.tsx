
import Image from "next/image";
import Link from "next/link";
import styles from "./page.module.css";
import { createClient as createSupabaseServerClient } from "@/utils/supabase/server";

const categories = [
  {
    name: "Mathematics",
    description: "Numbers, calculations, geometry and problem solving.",
    icon: "M",
  },
  {
    name: "English",
    description: "Reading, writing, grammar and communication skills.",
    icon: "E",
  },
  {
    name: "Kinyarwanda",
    description: "Language, reading, writing and communication.",
    icon: "K",
  },
  {
    name: "Science",
    description: "Science, health, nature and the environment.",
    icon: "S",
  },
  {
    name: "Social Studies",
    description: "History, geography, society and citizenship.",
    icon: "SS",
  },
];

const schoolPhotos = Array.from({ length: 21 }, (_, index) => ({
  src: `/school-gallery/school-photo-${String(index + 1).padStart(2, "0")}.jpeg`,
  alt: `EP APPEC Remera Rukoma school photo ${index + 1}`,
}));

function SchoolPhotoStrip({
  photos,
  label,
}: {
  photos: typeof schoolPhotos;
  label: string;
}) {
  return (
    <div className={styles.photoStrip} role="group" aria-label={label}>
      {photos.map((photo) => (
        <figure className={styles.photoTile} key={photo.src}>
          <div className={styles.photoFrame}>
            <Image
              src={photo.src}
              alt={photo.alt}
              fill
              sizes="(max-width: 600px) 50vw, (max-width: 1000px) 33vw, 25vw"
              className={styles.photoImage}
            />
          </div>
        </figure>
      ))}
    </div>
  );
}
export default async function HomePage() {
  const supabase = await createSupabaseServerClient();
  const now = new Date().toISOString();

  const [announcementsResult, eventsResult] = await Promise.all([
    supabase.from("announcements").select("id,title,content")
      .eq("is_published", true)
      .order("created_at", { ascending: false }).limit(5),
    supabase.from("school_events").select("id,title,description,venue,event_date")
      .eq("is_published", true)
      .gte("event_date", now)
      .order("event_date", { ascending: true }).limit(5),
  ]);

  const announcements = announcementsResult.data || [];
  const events = eventsResult.data || [];

  return (
    <div className={styles.home}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand}>
            <Image src="/school-logo.png" alt="EP APPEC Remera Rukoma official school logo" width={64} height={64} className={styles.logo} priority />
            <div>
              <span className={styles.brandName}>EP APPEC</span>
              <span className={styles.brandSubtitle}>
                Remera Rukoma E-Learning Platform
              </span>
            </div>
          </Link>

          <nav className={styles.nav} aria-label="Main navigation">
            <Link href="/">Home</Link>
            <Link href="/classes">Classes</Link>
            <Link href="/login">Admissions</Link>
            <Link href="#guides">Online Guides</Link>
            <Link href="/student/materials">E-Resources</Link>
            <Link href="/student/courses">Online Courses</Link>
            <Link href="/login" className={styles.loginButton}>
              Log in
            </Link>
          </nav>
        </div>
      </header>

      <main className={styles.main} id="home">
        <div className={styles.container}>
          <div className={styles.layout}>
            <aside className={styles.sidebar}>
              <section className={styles.sideCard}>
                <div className={styles.sideTitle}>Learning Navigation</div>
                <div className={styles.sideBody}>
                  <Link href="/" className={styles.sideLink}>Home</Link>
                  <Link href="/login" className={styles.sideLink}>Student Dashboard</Link>
                  <Link href="/teacher/login" className={styles.sideLink}>Teacher Dashboard</Link>
                  <Link href="/admin/login" className={styles.sideLink}>Administration</Link>
                  <Link href="/student/courses" className={styles.sideLink}>All Courses</Link>
                  <Link href="/classes" className={styles.sideLink}>Class Groups</Link>
                  <Link href="/student/materials" className={styles.sideLink}>Learning Materials</Link>
                </div>
              </section>

              <section className={styles.sideCard}>
                <div className={styles.sideTitle}>Course Categories</div>
                <div className={styles.sideBody}>
                  {categories.map((category) => (
                    <Link
                      key={category.name}
                      href="/student/courses"
                      className={styles.sideLink}
                    >
                      {category.name}
                    </Link>
                  ))}
                </div>
              </section>

              <section className={styles.sideCard}>
                <div className={styles.sideTitle}>Support Contacts</div>
                <div className={styles.sideText}>
                  EP APPEC Remera Rukoma
                  <br />
                  Email: kalisajeanbaptiste33@gmail.com
                  <br />
                  IT Support: 0792441035<br />Headteacher: 0788598431<br />DOS: 0789963209
                </div>
              </section>

              <section className={styles.sideCard}>
                <div className={styles.sideTitle}>Site News & Forum</div>
                <div className={styles.sideBody}>
                  <div className={styles.sideText}>
                    {announcements.length ? announcements.map((item) => (
                      <div key={item.id} style={{ marginBottom: 14 }}>
                        <strong>{item.title}</strong>
                        <p style={{ whiteSpace: "pre-wrap" }}>{item.content}</p>
                      </div>
                    )) : <p>No published announcements at the moment.</p>}
                  </div>
                  <Link href="/login" className={styles.sideLink}>
                    Student Discussions
                  </Link>
                  <Link href="/login" className={styles.sideLink}>
                    Teacher Updates
                  </Link>
                </div>
              </section>

              <section className={styles.sideCard}>
                <div className={styles.sideTitle}>Activities & Resources</div>
                <div className={styles.sideBody}>
                  <Link href="/student/materials" className={styles.sideLink}>
                    Learning Resources
                  </Link>
                  <Link href="/student/courses" className={styles.sideLink}>
                    Online Lessons
                  </Link>
                  <Link href="/login" className={styles.sideLink}>
                    Assignments
                  </Link>
                </div>
              </section>

              <section className={styles.sideCard}>
                <div className={styles.sideTitle}>Upcoming Events</div>
                <div className={styles.sideText}>
                  {events.length ? events.map((event) => (
                    <div key={event.id} style={{ marginBottom: 14 }}>
                      <strong>{event.title}</strong>
                      <p>{new Date(event.event_date).toLocaleString()}</p>
                      {event.venue && <p>Venue: {event.venue}</p>}
                      {event.description && <p>{event.description}</p>}
                    </div>
                  )) : <p>No upcoming published events at the moment.</p>}
                </div>
              </section>

              <section className={styles.sideCard}>
                <div className={styles.sideTitle}>Online Access</div>
                <div className={styles.sideBody}>
                  <Link href="/login" className={styles.sideLink}>Log in</Link>
                  <Link href="/login" className={styles.sideLink}>Calendar & Updates</Link>
                </div>
              </section>
            </aside>

            <div className={styles.content}>
              <section className={styles.hero}>
                <div className={styles.heroLabel}>
                  EP APPEC REMERA RUKOMA &middot; KAMONYI DISTRICT
                </div>

                <h1>
                  Welcome to EP APPEC Remera Rukoma E-Learning Platform
                </h1>

                <p>
                  Discover a better way to learn. Access online courses,
                  lessons, educational resources and assignments in one
                  convenient digital learning environment.
                </p>

                <div className={styles.heroActions}>
                  <Link href="/login" className={styles.primaryButton}>
                    Access Your Account
                  </Link>
                  <Link href="/student/courses" className={styles.secondaryButton}>
                    Explore Courses
                  </Link>
                </div>
              </section>

              <section className={styles.section}>
                <div className={styles.sectionHeading}>
                  <h2>Welcome to Our School</h2>
                  <p>
                    Supporting teaching and learning through accessible
                    digital education.
                  </p>
                </div>

                <div className={styles.sideCard}>
                  <div className={styles.sideText}>
                    EP APPEC Remera Rukoma is located in Rukoma Sector,
                    Kamonyi District, Rwanda. We support learners
                    and teachers with access to digital learning materials,
                    courses and educational activities.
                  </div>
                </div>
              </section>


                            <section className={styles.section}>
                <div className={styles.sectionHeading}>
                  <h2>Explore Course Categories</h2>
                  <p>Select a subject to explore available learning content.</p>
                </div>

                <div className={styles.courseGrid}>
                  {categories.map((category) => (
                    <Link
                      href="/student/courses"
                      key={category.name}
                      className={styles.courseCard}
                    >
                      <div className={styles.courseIcon}>
                        {category.icon}
                      </div>
                      <h3>{category.name}</h3>
                      <p>{category.description}</p>
                    </Link>
                  ))}
                </div>
              </section>


              <section className={styles.section} id="guides">
                <div className={styles.sectionHeading}>
                  <h2>Online Guides & Manuals</h2>
                  <p>
                    Helpful guidance for using the school e-learning platform.
                  </p>
                </div>

                <div className={styles.guideGrid}>
                  <Link href="/login" className={styles.guideCard}>
                    <h3>Student Guide</h3>
                    <p>
                      Learn how to access courses, study lessons, find
                      materials and follow assignments.
                    </p>
                    <span>Access student area &rarr;</span>
                  </Link>

                  <Link href="/login" className={styles.guideCard}>
                    <h3>Teacher Guide</h3>
                    <p>
                      Learn how to access teaching tools, courses, lessons
                      and learning resources.
                    </p>
                    <span>Access teacher area &rarr;</span>
                  </Link>
                </div>
              </section>

              <SchoolPhotoStrip photos={schoolPhotos.slice(9, 15)} label="School activities photographs" />

              <section className={styles.section}>
                <div className={styles.sectionHeading}>
                  <h2>Quick Access</h2>
                  <p>Choose your learning or administration area.</p>
                </div>

                <div className={styles.quickAccess}>
                  <Link href="/login" className={styles.quickCard}>
                    Student Portal &rarr;
                  </Link>
                  <Link href="/teacher/login" className={styles.quickCard}>
                    Teacher Portal &rarr;
                  </Link>
                  <Link href="/admin/login" className={styles.quickCard}>
                    Admin Portal &rarr;
                  </Link>
                </div>
              </section>

              <SchoolPhotoStrip photos={schoolPhotos.slice(15, 21)} label="More photographs from our school" />
            </div>
          </div>
        </div>
      </main>

      <section className={styles.contact} id="contact">
        <div className={styles.container}>
          <div className={styles.sectionHeading}>
            <h2>Contact Our School</h2>
            <p>Get in touch with EP APPEC Remera Rukoma.</p>
          </div>

          <div className={styles.contactGrid}>
            <div className={styles.contactItem}>
              <strong>School Location</strong>
              Kamonyi District &middot; Rukoma Sector &middot; Rwanda
            </div>

            <div className={styles.contactItem}>
              <strong>Email Address</strong>
              <span>kalisajeanbaptiste33@gmail.com</span>
            </div>

            <div className={styles.contactItem}>
  <strong>Telephone</strong>
  <span>IT Support: 0792441035</span>
  <span>Headteacher: 0788598431</span>
  <span>DOS: 0789963209</span>
</div>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={`${styles.container} ${styles.footerInner}`}>
          <div>
            <strong>EP APPEC Remera Rukoma</strong>
            <div className={styles.footerMuted}>E-Learning Platform</div>
          </div>

          <div className={styles.footerMuted}>
            Kamonyi District &middot; Rukoma Sector &middot; Rwanda
          </div>

          <div className={styles.footerMuted}>
            &copy; 2026 EP APPEC Remera Rukoma
            <br />
            Developed by IT GILBERT NDORIMANA
          </div>
        </div>
      </footer>
    </div>
  );
}







