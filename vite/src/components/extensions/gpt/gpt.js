import { verifiedFetch } from "../../../verifiedFetch";
import { Extension } from '@tiptap/core'

function preparePrompt(editor, completionType = 'prompted') {
  const { from, to } = editor.state.selection
  const doc = editor.state.doc
  const selected = doc.textBetween(from, to, '\n')
  let userPrompt = ''
  if (completionType === 'prompted') {
    userPrompt = prompt(selected ? 'Tell the AI how to modify the selection' : 'Tell the AI what to add')
    if (!userPrompt) return {}
  }
  const prefix = doc.textBetween(0, from, '\n').replace(/\/$/, '')
  const suffix = doc.textBetween(to, doc.content.size, '\n')
  return { completePrompt: prefix + '>>>' + selected + '<<<' + suffix, userPrompt, operation: 'insert' }
}

async function completeSelection(prompt, userPrompt, operation) {
  return verifiedFetch("/editor", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: prompt,
      instruction: userPrompt,
      operation: operation
    }),
  })
}


export const Gpt = Extension.create({
  name: "gpt",

  addStorage() {
    return {
      loading: false,
    }
  },


  addKeyboardShortcuts() {
    return {
      'Mod-l': () => this.editor.commands.gpt(),
    }
  },

  addCommands() {
    return {
      gpt: (completionType) => ({ tr }) => {
        const { completePrompt, userPrompt, operation } = preparePrompt(this.editor, completionType)
        if (!completePrompt || this.storage.loading) return false
        const { from, to } = tr.selection
        const doc = tr.doc
        this.storage.loading = true
        completeSelection(completePrompt, userPrompt, operation)
          .then(response => response.json())
          .then(json => {
            if (!json.text) {
              $.toast({ class: 'error', message: json.error || 'Sorry, something went wrong' })
              return
            }
            if (!this.editor.state.doc.eq(doc)) {
              $.toast({ class: 'error', message: 'The document changed. Please try again.' })
              return
            }
            this.editor.view.dispatch(this.editor.state.tr.insertText(json.text, from, to))
            this.editor.commands.focus()
          })
          .catch(() => $.toast({ class: 'error', message: 'Sorry, something went wrong' }))
          .finally(() => { this.storage.loading = false })
        return true
      },
    }
  }
})
