import {creator} from '../../lib/accounts';
import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import OrganisationWorkspace from './workspace';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{create?:string}>}){const create=(await searchParams).create==='1';if(!await creator((await headers()).get('cookie')))redirect('/login?returnTo='+encodeURIComponent(create?'/organisations?create=1':'/organisations'));return <OrganisationWorkspace createIntent={create}/>;}
