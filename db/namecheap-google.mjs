import { transaction } from './namecheap.mjs';

export async function googleAccount(pool, { subject, email, linkUserId, tokenHash }) {
  return transaction(pool, async connection => {
    if (linkUserId) {
      const [[user]] = await connection.execute(
        'SELECT email, suspended_at FROM creator_users WHERE id=? FOR UPDATE', [linkUserId],
      );
      if (!user || user.suspended_at !== null || user.email !== email) return 'link-failed';
      try {
        await connection.execute('INSERT INTO creator_google_identities (google_subject,user_id) VALUES (?,?)', [subject, linkUserId]);
      } catch (error) {
        if (error?.code !== 'ER_DUP_ENTRY') throw error;
        const [[identity]] = await connection.execute('SELECT user_id FROM creator_google_identities WHERE google_subject=? FOR UPDATE', [subject]);
        if (identity?.user_id !== linkUserId) return 'link-failed';
      }
      return 'linked';
    }

    const [[identity]] = await connection.execute(
      'SELECT user_id FROM creator_google_identities WHERE google_subject=?', [subject],
    );
    let userId = identity?.user_id;
    if (userId) {
      const [[user]] = await connection.execute('SELECT suspended_at FROM creator_users WHERE id=? FOR UPDATE', [userId]);
      if (!user || user.suspended_at !== null) return 'unavailable';
    } else {
      userId = crypto.randomUUID();
      try {
        // A non-hex marker cannot match a password hash. Email recovery can
        // set a normal password later if the account owner wants one.
        await connection.execute(
          'INSERT INTO creator_users (id,email,password_hash,salt,created) VALUES (?,?,?,?,?)',
          [userId, email, 'google-only', crypto.randomUUID(), new Date().toISOString()],
        );
      } catch (error) {
        if (error?.code === 'ER_DUP_ENTRY') return 'email-in-use';
        throw error;
      }
      await connection.execute('INSERT INTO creator_google_identities (google_subject,user_id) VALUES (?,?)', [subject, userId]);
    }
    await connection.execute('INSERT INTO creator_sessions (token_hash,user_id,expires) VALUES (?,?,?)', [tokenHash, userId, Date.now() + 604800000]);
    return identity ? 'signed-in' : 'created';
  });
}
