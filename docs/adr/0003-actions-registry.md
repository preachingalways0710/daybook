# 3. Buttons register their actions where their screen lives

Date: 2026-12-19 · Status: accepted

Buttons, forms and switches name what they do with `data-act`. A feature module registers its own handlers with `registerActions('click' | 'submit' | 'change', { name: fn })` from `js/actions.js`, next to the HTML that shows them. app.js's document listeners call `runAction` first and keep their own switch only for actions not yet moved. New features should register, not add cases to app.js. First user: `js/settings.js`.
