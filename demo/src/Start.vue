<script setup lang="ts">
import { TaoLanguageSwitch } from '@1337exp/taoui';
import { i18n, locale, setLanguage, t } from './i18n';

const repo = 'https://github.com/1337exp/taoeditor';
const sources = [
    { path: 'src/core', label: 'start.sources.core' },
    { path: 'src/editor', label: 'start.sources.editor' },
    { path: 'src/vue', label: 'start.sources.viewer' },
    { path: 'src/vue/taoui', label: 'start.sources.taoui' },
] as const;
const commands = [
    { command: 'npm run dev', label: 'start.commands.dev' },
    { command: 'npm test', label: 'start.commands.test' },
    { command: 'npm run typecheck', label: 'start.commands.typecheck' },
    { command: 'npm run build', label: 'start.commands.build' },
] as const;
</script>

<template>
    <main class="start">
        <header class="start-header">
            <div>
                <h1>TaoEditor</h1>
                <p>{{ t('start.tagline') }}</p>
            </div>
            <div class="start-tools">
                <nav class="start-links" :aria-label="t('start.documentation')">
                    <a :href="`${repo}/blob/main/${locale === 'ru' ? 'README.ru.md' : 'README.md'}`" :hreflang="locale">README</a>
                    <a :href="`${repo}/blob/main/docs/architecture.ru.md`" hreflang="ru">{{ t('start.architecture') }}</a>
                </nav>
                <TaoLanguageSwitch :model-value="locale" :languages="i18n.codes" :apply="false" @update:model-value="setLanguage" />
            </div>
        </header>

        <div class="launch-grid">
            <section class="launch-card" aria-labelledby="demo-title">
                <h2 id="demo-title">{{ t('start.demo.title') }}</h2>
                <p>{{ t('start.demo.description') }}</p>
                <a class="action action-primary" href="./demo/">{{ t('start.demo.open') }}</a>
            </section>

            <section class="launch-card" aria-labelledby="lab-title">
                <h2 id="lab-title">{{ t('start.lab.title') }}</h2>
                <p>{{ t('start.lab.description') }}</p>
                <ul class="lab-links">
                    <li><a href="./lab/">{{ t('start.lab.engine') }}</a></li>
                    <li><a href="./lab/#vue-editor">{{ t('start.lab.editor') }}</a></li>
                    <li><a href="./lab/#viewer">{{ t('start.lab.viewer') }}</a></li>
                </ul>
            </section>
        </div>

        <section class="reference" aria-labelledby="sources-title">
            <h2 id="sources-title">{{ t('start.sources.title') }}</h2>
            <dl>
                <div v-for="source in sources" :key="source.path">
                    <dt><a :href="`${repo}/tree/main/${source.path}`"><code>{{ source.path }}</code></a></dt>
                    <dd>{{ t(source.label) }}</dd>
                </div>
            </dl>
        </section>

        <section class="reference" aria-labelledby="commands-title">
            <h2 id="commands-title">{{ t('start.commands.title') }}</h2>
            <dl>
                <div v-for="entry in commands" :key="entry.command">
                    <dt><code>{{ entry.command }}</code></dt>
                    <dd>{{ t(entry.label) }}</dd>
                </div>
            </dl>
        </section>
    </main>
</template>
