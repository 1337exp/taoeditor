import type { RefInfo, RefItem } from '@1337exp/taoeditor/vue/taoui';
import { t } from './i18n';

/**
 * A fake book: who and what a ref can point at. The editor never sees it: the app answers «Link to…» through `refs` and tells
 * what a ref is through `refInfo`.
 * Выдуманная книга: на кого и что может указывать метка. Редактор её не видит: приложение отвечает через `refs` и `refInfo`.
 */
const BOOK: readonly { id: string; label: string; kind: 'character' | 'place'; also?: string }[] = [
    { id: 'c1', label: 'Mira', kind: 'character', also: 'the keeper’s daughter' },
    { id: 'c2', label: 'Tomas', kind: 'character', also: 'the old keeper' },
    { id: 'p1', label: 'The Lighthouse', kind: 'place' },
    { id: 'p2', label: 'Saltmarsh', kind: 'place' },
];

const item = (entry: (typeof BOOK)[number]): RefItem => ({
    id: entry.id,
    label: entry.label,
    hint: t(`article.kinds.${entry.kind}` as never),
    ...(entry.kind === 'place' ? { icon: 'tao-globe' } : {}),
});

/** Answers a little late, like a server would; finds by the name and by what else the thing is called. */
export function searchBook(query: string): Promise<RefItem[]> {
    const q = query.toLowerCase();
    return new Promise((resolve) => {
        setTimeout(() => resolve(BOOK.filter((b) => b.label.toLowerCase().includes(q) || (b.also ?? '').includes(q)).map(item)), 80);
    });
}

/** What a ref points at now; `x1` stands for something that was deleted. */
export function bookInfo(id: string): RefInfo | undefined {
    const found = BOOK.find((b) => b.id === id);
    return found ? { label: found.label, hint: t(`article.kinds.${found.kind}` as never) } : undefined;
}
