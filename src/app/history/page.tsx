'use client';

import { History as Icon } from 'lucide-react';
import { LibraryPage } from '@/components/VideoLists';

export default function Page() { return <LibraryPage kind="history" icon={<Icon size={28}/>}/>; }
