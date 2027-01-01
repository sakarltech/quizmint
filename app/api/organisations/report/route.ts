import {creator} from '../../../../lib/accounts';
import {response} from '../../../../lib/server';
import {assignmentStore} from '../../../../lib/assignment-store';
export const dynamic='force-dynamic';
export async function GET(req:Request){const user=await creator(req.headers.get('cookie'));if(!user)return response({error:'Sign in to your creator account.'},401);const id=new URL(req.url).searchParams.get('id');if(!id||!/^[a-f0-9]{32}$/.test(id))return response({error:'Organisation not found.'},404);const report=await (await assignmentStore()).report(id,user.id);return report?response({report:{...report,average:Number(report.completed)>=5?report.average:null}}):response({error:'Organisation not found or access denied.'},404);}
