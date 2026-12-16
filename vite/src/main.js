import { createApp } from 'vue'
import Write from './Write.vue'
import Chat from './Chat.vue'


import './assets/main.css'

if (document.querySelector('#write')) createApp(Write).mount('#write')
if (document.querySelector('#chat')) createApp(Chat).mount('#chat')
