'use client';

import { ThumbsUp as Icon } from 'lucide-react';
import { LibraryPage } from '@/components/VideoLists';

export default function Page() { return <LibraryPage kind="liked" icon={<Icon size={28}/>}/>; }
