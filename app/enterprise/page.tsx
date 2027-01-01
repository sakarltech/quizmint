import type { Metadata } from 'next';
import { ArrowRight, BarChart3, BookOpen, Check, ShieldCheck, Users } from 'lucide-react';
import Brand from '../../components/brand';
import styles from './enterprise.module.css';

export const metadata: Metadata = {
  title: 'QuizMint Enterprise | Schools and organisations',
  description: 'Bring educators together, assign quizzes and understand learning across your organisation.',
};

const features = [
  { Icon: Users, title: 'Bring your team together', description: 'Invite educators, manage roles and keep organisation quizzes separate from personal work.' },
  { Icon: BookOpen, title: 'Assign and follow up', description: 'Create learner groups, send private quiz links and review submissions with question-level insights.' },
  { Icon: BarChart3, title: 'See the bigger picture', description: 'Give owners and admins an overview of membership, quizzes, assignments and submissions.' },
];

export default function Enterprise() {
  return (
    <>
      <header className={styles.header}>
        <Brand />
        <nav aria-label="Enterprise navigation">
          <a href="/">Home</a>
          <a href="/pricing">Pricing</a>
        </nav>
      </header>
      <main className={styles.page}>
        <section className={styles.hero} aria-labelledby="enterprise-title">
          <p className={styles.label}>QuizMint Enterprise</p>
          <h1 id="enterprise-title">Bring your educators together.</h1>
          <p className={styles.intro}>
            Give your school, training provider or organisation a shared home for quizzes, learner groups and results.
          </p>
          <a className={styles.primary} href="/pricing">Explore plans <ArrowRight size={18} aria-hidden="true" /></a>
        </section>

        <section className={styles.features} aria-label="Enterprise features">
          {features.map(({ Icon, title, description }) => (
            <article className={styles.card} key={title}>
              <span className={styles.icon}><Icon size={23} aria-hidden="true" /></span>
              <h2>{title}</h2>
              <p>{description}</p>
            </article>
          ))}
        </section>

        <section className={styles.details} aria-labelledby="enterprise-details">
          <h2 id="enterprise-details">How Enterprise works</h2>
          <ul>
            <li>
              <span className={styles.icon}><Check size={21} aria-hidden="true" /></span>
              <p><strong>Separate sign-ins for educators.</strong> Learners can complete an assignment using a private link without creating an account.</p>
            </li>
            <li>
              <span className={styles.icon}><ShieldCheck size={21} aria-hidden="true" /></span>
              <p><strong>Individual results for the responsible teacher.</strong> Organisation reports show aggregate results, with averages available from five submissions.</p>
            </li>
          </ul>
          <p className={styles.note}>
            Private links can be forwarded and do not verify a learner’s identity. Assignments support untimed quizzes without uploaded question images. Due dates are reminders, and progress is saved on submission.
          </p>
        </section>
      </main>
      <footer className={styles.footer}>
        <strong>QuizMint</strong>
        <a href="/">Home</a>
        <a href="/pricing">Pricing</a>
        <a href="/privacy">Privacy Policy</a>
      </footer>
    </>
  );
}
