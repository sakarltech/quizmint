import {transaction} from './namecheap.mjs';

// Seat mutations lock the same subscription row, preventing concurrent
// assignments from exceeding the paid quantity.
export function enterpriseRepository(pool) {
 return {
  async hasUnlimited(userId,now=Date.now()) {
   const [rows]=await pool.execute("SELECT 1 FROM enterprise_teacher_seats t JOIN enterprise_subscriptions s ON s.organisation_id=t.organisation_id JOIN organisation_members m ON m.organisation_id=t.organisation_id AND m.user_id=t.user_id WHERE t.user_id=? AND s.status IN ('active','trialing') AND s.paid_until>? LIMIT 1",[userId,now]);
   return rows.length>0;
  },
  async assignSeat(organisationId,actorId,userId,now=Date.now()) {
   return transaction(pool,async connection=>{
    const [subscriptions]=await connection.execute('SELECT seat_limit,status,paid_until FROM enterprise_subscriptions WHERE organisation_id=? FOR UPDATE',[organisationId]);
    const subscription=subscriptions[0];
    if(!subscription||!['active','trialing'].includes(subscription.status)||Number(subscription.paid_until)<=now)return false;
    const [actors]=await connection.execute("SELECT user_id FROM organisation_members WHERE organisation_id=? AND user_id=? AND role IN ('owner','admin')",[organisationId,actorId]);
    if(!actors.length)return false;
    const [members]=await connection.execute('SELECT user_id FROM organisation_members WHERE organisation_id=? AND user_id=? FOR UPDATE',[organisationId,userId]);
    if(!members.length)return false;
    const [seats]=await connection.execute('SELECT user_id FROM enterprise_teacher_seats WHERE organisation_id=?',[organisationId]);
    if(seats.some(seat=>seat.user_id===userId))return true;
    if(seats.length>=Number(subscription.seat_limit))return false;
    await connection.execute('INSERT INTO enterprise_teacher_seats(organisation_id,user_id,assigned) VALUES(?,?,?)',[organisationId,userId,now]);
    return true;
   });
  },
  async removeSeat(organisationId,actorId,userId) {
   return transaction(pool,async connection=>{
    const [subscriptions]=await connection.execute('SELECT organisation_id FROM enterprise_subscriptions WHERE organisation_id=? FOR UPDATE',[organisationId]);
    if(!subscriptions.length)return false;
    const [actors]=await connection.execute("SELECT user_id FROM organisation_members WHERE organisation_id=? AND user_id=? AND role IN ('owner','admin')",[organisationId,actorId]);
    if(!actors.length)return false;
    const [result]=await connection.execute('DELETE FROM enterprise_teacher_seats WHERE organisation_id=? AND user_id=?',[organisationId,userId]);
    return result.affectedRows>0;
   });
  },
 };
}
