import { createApp } from 'vue';
import { initI18n } from './i18n';
import Start from './Start.vue';

const theme = matchMedia('(prefers-color-scheme: light)');
const applyTheme = () => {
    document.documentElement.dataset.taoMode = theme.matches ? 'light' : 'dark';
};
applyTheme();
theme.addEventListener('change', applyTheme);

initI18n();
createApp(Start).mount('#app');
