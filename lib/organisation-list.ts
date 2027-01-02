export const ORGANISATIONS_PER_PAGE=10;
export type OrganisationListItem={name:string;role:string};
export function filterOrganisations<T extends OrganisationListItem>(list:T[],query:string,role:string):T[]{
 const q=query.trim().toLowerCase();
 return list.filter(org=>(role==='all'||org.role===role)&&(!q||org.name.toLowerCase().includes(q)));
}
export function paginateOrganisations<T>(list:T[],page:number,perPage=ORGANISATIONS_PER_PAGE){
 const totalPages=Math.max(1,Math.ceil(list.length/perPage));
 const current=Math.min(Math.max(1,page),totalPages);
 return {items:list.slice((current-1)*perPage,current*perPage),page:current,totalPages,total:list.length,from:list.length?(current-1)*perPage+1:0,to:Math.min(list.length,current*perPage)};
}
