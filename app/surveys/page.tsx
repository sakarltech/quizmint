import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {creator} from '../../lib/accounts';
import {creatorRole} from '../../lib/server';
import SurveyDashboard from './survey-dashboard';
export const dynamic='force-dynamic';
export default async function Page(){const user=await creator((await headers()).get('cookie'));if(!user)redirect('/login?next=surveys');return <SurveyDashboard showAdminLink={creatorRole(user) === 'admin'}/>;}
