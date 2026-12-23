'use client';

import { Clock as Icon } from 'lucide-react';
import { LibraryPage } from '@/components/VideoLists';

export default function Page() { return <LibraryPage kind="later" icon={<Icon size={28}/>}/>; }
