<script>
import Editor from "./components/Editor.vue";

export default {
  name: "App",
  components: {
    Editor,
  },
  props: {
    debug: {
      type: Boolean,
      default: import.meta.env.DEV,
    },
  },
  data() {
    let $this = this;
    return {
      loading: false,
      content: `
        <p>But as she gets to know Alex better, Emma realizes that he sees her in a way that no one else ever has. He appreciates her for who she is, and he encourages her to pursue her dreams and follow her heart.</p>
        <p>As they spend more time together, Alex and Emma's love for each other deepens. And on a starry night in the park, surrounded by the twinkling lights of the city, Alex proposes to Emma.</p>`,
    };
  },
};
</script>

<template>
  <div class="ui basic segment">
    <h1>Write</h1>
    <editor v-model="content" />
  </div>
</template>

<style scoped>
p {
  line-height: 3em;
}

a.hovering {
  visibility: hidden;
}

.hover-parent:hover a.hovering {
  visibility: visible;
}

@keyframes grow-shrink {
  0% {
    transform: scaleY(1);
    transform-origin: bottom;
    transition-duration: 0.2ms;
    transition-timing-function: ease-in-out;
  }
  20% {
    transform: scaleY(1.05);
    transform-origin: bottom;
    transition-duration: 0.2ms;
    transition-timing-function: ease-in-out;
  }
  40% {
    transform: scaleY(1);
    transform-origin: bottom;
  }
  60% {
    transform: scaleY(1.05);
    transform-origin: bottom;
  }
  80% {
    transform: scaleY(1);
    transform-origin: bottom;
  }
}

.page.header span.text {
  font-family: "Fredoka One", cursive !important;
  font-size: 2em !important;
  letter-spacing: 2px;
  vertical-align: bottom;
  line-height: 1em;
  background: linear-gradient(to right, #333 75%, #ccc 70%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

em[data-emoji="shoulders"]:before {
  background-image: url(./assets/shoulders.svg);
}

h1:hover em:before {
  animation: grow-shrink 500ms 1;
}

textarea.resize {
  border-top-right-radius: 0 !important;
  border-bottom-right-radius: 0 !important;
}

/* h1 span.emoji {
  position: relative;

}

h1 span.emoji em {
  position: absolute;
  top: 0;
  left: 0;
} */

@keyframes rotate-think {
  0% {
    /* transform: rotate(-10deg); */
    transform: rotate3d(1, 0, 1, 125deg);
    /* transition-duration: 2000ms; */
    transition-timing-function: ease-in-out;
  }
  20% {
    transform: rotate(0deg);
    /* transition-duration: 200ms; */
    transition-timing-function: ease-in-out;
  }
}

tr:hover em[data-emoji=":thinking:"]:before {
  animation: rotate-think 2s 1;
}

tr:hover em[data-emoji=":robot:"]:before {
  animation: grow-shrink 500ms 1;
}
</style>
