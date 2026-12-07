<script setup lang="ts">
import { TaoButton, TaoSegmented, TaoSegmentedOption, TaoSwitch, toast } from '@1337exp/taoui';
import { PROFILES, toHtml, toPlainText, type Doc } from '@1337exp/taoeditor/core';
import { TaoEditorView } from '@1337exp/taoeditor/vue';
import { DEFAULT_TOOLBAR, TaoEditor } from '@1337exp/taoeditor/vue/taoui';
import { computed, ref } from 'vue';
import { t } from '../i18n';
import { bookInfo, searchBook } from '../book';
import { searchPeople } from '../people';
import { SAMPLE_ARTICLE } from '../samples';

const doc = ref<Doc | null>(JSON.parse(JSON.stringify(SAMPLE_ARTICLE)) as Doc);
const view = ref<'reader' | 'json' | 'html' | 'text'>('reader');
const showRefs = ref(true);
// linking is the main tool of a book: «Link to…» first, a group of its own (a name given twice shows where it comes first)
const tools = [['ref'], ...DEFAULT_TOOLBAR] as const;

/** A ref was opened (Ctrl/Cmd+click, «Open»): the app would show the character or the place. */
function opened(id: string): void {
    toast.info(t('article.opened', [bookInfo(id)?.label ?? id]));
}

const output = computed(() => {
    if (view.value === 'json') return JSON.stringify(doc.value, null, 1);
    if (view.value === 'html') return doc.value ? toHtml(doc.value, PROFILES.article) : '';
    return doc.value ? toPlainText(doc.value) : '';
});

function load(): void {
    doc.value = JSON.parse(JSON.stringify(SAMPLE_ARTICLE)) as Doc;
}
function setView(value: string | number | boolean | undefined): void {
    if (value === 'reader' || value === 'json' || value === 'html' || value === 'text') view.value = value;
}
</script>

<template>
    <section class="section">
        <h2>{{ t('article.title') }}</h2>
        <p class="hint">{{ t('article.hint') }}</p>

        <TaoEditor
            v-model="doc"
            profile="article"
            sticky
            emoji
            :mentions="searchPeople"
            :refs="searchBook"
            :ref-info="bookInfo"
            :show-refs="showRefs"
            :tools="tools"
            :label="t('article.title')"
            @ref-open="opened"
        />
        <div class="row">
            <TaoButton variant="secondary" @click="load">{{ t('article.load') }}</TaoButton>
            <TaoButton variant="text" tone="neutral" @click="doc = null">{{ t('article.clear') }}</TaoButton>
            <TaoSwitch v-model="showRefs" :label="t('article.showRefs')" />
            <TaoSegmented :model-value="view" aria-label="view" @update:model-value="setView">
                <TaoSegmentedOption value="reader" :label="t('article.reader')" />
                <TaoSegmentedOption value="json" label="JSON" />
                <TaoSegmentedOption value="html" label="HTML" />
                <TaoSegmentedOption value="text" :label="t('article.text')" />
            </TaoSegmented>
        </div>

        <div v-if="view === 'reader'" class="reader">
            <TaoEditorView :doc="doc" profile="article" :class="['tao-prose', { 'tao-refs-hidden': !showRefs }]" @ref-open="opened" />
        </div>
        <pre v-else class="json">{{ output }}</pre>
    </section>
</template>
