export default function Link(props){return <a {...props}/>}
export const useRouter=()=>({push:url=>location.assign(url),refresh:()=>{}})
export const useParams=()=>({id:location.pathname.split('/')[2]})
export const usePathname=()=>location.pathname
export const useSearchParams=()=>new URLSearchParams(location.search)
