<script setup lang="ts">
import { TaoHosts, TaoSegmented, TaoSegmentedOption, TaoTabs, TaoThemeToggle, type TaoModeChoice } from '@1337exp/taoui';
import { computed, ref } from 'vue';
import { i18n, locale, setLanguage, t } from './i18n';
import ArticleDemo from './sections/ArticleDemo.vue';
import ChatDemo from './sections/ChatDemo.vue';
import CommentsDemo from './sections/CommentsDemo.vue';
import FeaturesDemo from './sections/FeaturesDemo.vue';
import { mode } from './theme';

const tab = ref('comments');
const tabs = computed(() => [
    { id: 'comments', label: t('tabs.comments') },
    { id: 'chat', label: t('tabs.chat') },
    { id: 'article', label: t('tabs.article') },
    { id: 'features', label: t('tabs.features') },
]);

function setMode(next: TaoModeChoice): void {
    if (next !== 'system') mode.value = next;
}
</script>

<template>
    <main class="page">
        <header class="page-head">
            <div>
                <h1>{{ t('app.title') }}</h1>
                <p>{{ t('app.tagline') }}</p>
            </div>
            <div class="page-tools">
                <TaoSegmented :model-value="locale" :aria-label="t('app.language')" @update:model-value="setLanguage">
                    <TaoSegmentedOption v-for="code in i18n.codes" :key="code" :value="code" :label="code.toUpperCase()" />
                </TaoSegmented>
                <TaoThemeToggle :model-value="mode" :apply="false" @update:model-value="setMode" />
            </div>
        </header>

        <TaoTabs v-model="tab" :items="tabs" />

        <!-- every section stays mounted, so a draft or a document is still there when you come back -->
        <CommentsDemo v-show="tab === 'comments'" />
        <ChatDemo v-show="tab === 'chat'" />
        <ArticleDemo v-show="tab === 'article'" />
        <FeaturesDemo v-show="tab === 'features'" />
        <TaoHosts />
    </main>
</template>
