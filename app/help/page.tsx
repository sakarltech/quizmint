import { ArrowDownRight, ArrowRight, BookOpen, CircleHelp, Coins, FileText, Sparkles, Trophy, UserRound } from 'lucide-react';
import Brand from '../../components/brand';
import { helpArticles, helpLinks } from '../../lib/help-knowledge';
import styles from './help.module.css';

export const metadata = { title: 'Help centre · QuizMint' };

const topics = [
  { id: 'account', title: 'Account & setup', description: 'Get started, edit your profile or reset your password.', Icon: UserRound, colour: 'mint', articles: ['start', 'profile', 'password'] },
  { id: 'quizzes', title: 'Quizzes & results', description: 'Build a quiz, share it and review learner results.', Icon: BookOpen, colour: 'lavender', articles: ['manual', 'import', 'results', 'quiz-timing', 'library'] },
  { id: 'ai-tools', title: 'AI tools', description: 'Generate questions from notes, documents or recordings.', Icon: Sparkles, colour: 'peach', articles: ['ai', 'uploads', 'visuals'] },
  { id: 'surveys-guide', title: 'Surveys', description: 'Collect feedback and review responses.', Icon: FileText, colour: 'blue', articles: ['surveys'] },
  { id: 'arena-guide', title: 'Live Arena', description: 'Host a competition or join one with a room code.', Icon: Trophy, colour: 'yellow', articles: ['arena-host', 'arena-play'] },
  { id: 'billing-guide', title: 'Credits & billing', description: 'Understand your allowance, plans and payments.', Icon: Coins, colour: 'rose', articles: ['pricing', 'billing'] },
  { id: 'support-guide', title: 'Troubleshooting', description: 'Find fixes and get help from Minty.', Icon: CircleHelp, colour: 'mint', articles: ['troubleshooting'] },
] as const;

const articlesById = new Map(helpArticles.map(article => [article.id, article]));

export default function Help() {
  return (
    <>
      <header className="header">
        <Brand />
        <nav className="row" aria-label="Help navigation">
          <a className="text-link" href="/teacher">Creator space</a>
          <a className="text-link" href="/arena">Arena</a>
        </nav>
      </header>
      <main className="qm-help-shell">
        <div className={styles.page}>
          <section className={styles.hero} aria-labelledby="help-title">
            <p className={styles.label}>QuizMint Help Centre</p>
            <h1 id="help-title">How can we help?</h1>
            <p>Choose a topic to find a guide, or open Ask Minty for help with a specific question.</p>
          </section>

          <nav className={styles.tiles} aria-label="Help topics">
            {topics.map(({ id, title, description, Icon, colour }) => (
              <a className={styles.tile} data-colour={colour} href={'#' + id} key={id}>
                <span className={styles.icon}><Icon size={23} aria-hidden="true" /></span>
                <ArrowDownRight className={styles.tileArrow} size={18} aria-hidden="true" />
                <strong>{title}</strong>
                <span>{description}</span>
              </a>
            ))}
          </nav>

          <div className={styles.guides}>
            {topics.map(({ id, title, Icon, colour, articles }) => (
              <section id={id} className={styles.group} data-colour={colour} key={id} aria-labelledby={id + '-title'}>
                <h2 id={id + '-title'}><span className={styles.icon}><Icon size={19} aria-hidden="true" /></span>{title}</h2>
                {articles.map(articleId => {
                  const article = articlesById.get(articleId)!;
                  const link = helpLinks[article.link];
                  return (
                    <details className={styles.article} id={article.id} key={article.id}>
                      <summary>{article.title}</summary>
                      <div className={styles.answer}>
                        <p>{article.body}</p>
                        <a href={link.href}>{link.label}<ArrowRight size={16} aria-hidden="true" /></a>
                      </div>
                    </details>
                  );
                })}
              </section>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
