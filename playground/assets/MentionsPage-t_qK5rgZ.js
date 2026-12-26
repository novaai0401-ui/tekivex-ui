import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{E as t}from"./vendor-charts-CwZDMLnP.js";import{t as n}from"./TkxMentions-DKVk3h6C.js";import{t as r}from"./DemoSection-BRMbCPVA.js";import{t as i}from"./PropTable-DbqBIscg.js";import{t as a}from"./vendor-react-Bt0ctgpV.js";var o=e(t(),1),s=a(),c=[{name:`options`,type:`MentionOption[]`,default:`—`,description:`List of mentionable users/items. Each has value, label, and optional avatar URL.`,required:!0},{name:`value`,type:`string`,default:`''`,description:`Controlled text content of the textarea.`},{name:`onChange`,type:`(value: string) => void`,default:`undefined`,description:`Called on every keystroke with the full text content.`},{name:`trigger`,type:`string`,default:`'@'`,description:`Character that triggers the mention dropdown.`},{name:`placeholder`,type:`string`,default:`undefined`,description:`Placeholder text shown when the textarea is empty.`},{name:`label`,type:`string`,default:`undefined`,description:`Accessible label rendered above the textarea.`}],l=[{value:`alice`,label:`Alice Johnson`},{value:`bob`,label:`Bob Martinez`},{value:`carol`,label:`Carol Kim`},{value:`dave`,label:`Dave Chen`},{value:`emma`,label:`Emma Wilson`},{value:`frank`,label:`Frank O'Brien`},{value:`grace`,label:`Grace Patel`}],u=[{value:`bug`,label:`#bug`},{value:`feature`,label:`#feature`},{value:`docs`,label:`#docs`},{value:`design`,label:`#design`},{value:`urgent`,label:`#urgent`},{value:`review`,label:`#review`}];function d({theme:e}){let[t,a]=o.useState(``),[d,f]=o.useState(``),[p,m]=o.useState(`Hey @alice, can you look at `),h={height:`1px`,backgroundColor:e.border,margin:`48px 0`,border:`none`},g={marginTop:12,padding:`10px 14px`,borderRadius:8,backgroundColor:e.surfaceAlt,border:`1px solid ${e.border}`,fontSize:13,color:e.textMuted,fontFamily:`monospace`,minHeight:40,whiteSpace:`pre-wrap`};return s.jsxs(`div`,{style:{maxWidth:900,margin:`0 auto`,padding:`48px 32px 80px`},children:[s.jsx(r,{title:`Basic Mentions`,description:`Type @ to trigger the mention dropdown. Use arrow keys to navigate, Enter or click to select. Keyboard-fully accessible.`,theme:e,code:`<TkxMentions
  label="Comment"
  placeholder="Type @ to mention a team member..."
  options={[
    { value: 'alice', label: 'Alice Johnson' },
    { value: 'bob', label: 'Bob Martinez' },
    { value: 'carol', label: 'Carol Kim' },
  ]}
  value={value}
  onChange={setValue}
/>`,children:s.jsxs(`div`,{children:[s.jsx(n,{label:`Comment`,placeholder:`Type @ to mention a team member...`,options:l,value:t,onChange:a}),t&&s.jsx(`div`,{style:g,children:t})]})}),s.jsx(`hr`,{style:h}),s.jsx(r,{title:`Custom Trigger Character`,description:`Use any character as the trigger. Here # triggers label suggestions — great for tagging issues, tickets, or topics.`,theme:e,code:`<TkxMentions
  label="Add Labels"
  trigger="#"
  placeholder="Type # to add a label..."
  options={[
    { value: 'bug', label: '#bug' },
    { value: 'feature', label: '#feature' },
    { value: 'docs', label: '#docs' },
  ]}
  value={value}
  onChange={setValue}
/>`,children:s.jsxs(`div`,{children:[s.jsx(n,{label:`Add Labels`,trigger:`#`,placeholder:`Type # to add a label tag...`,options:u,value:d,onChange:f}),d&&s.jsx(`div`,{style:g,children:d})]})}),s.jsx(`hr`,{style:h}),s.jsx(r,{title:`Pre-filled Value`,description:`Controlled mode with an initial value. Continue typing @ to mention more team members.`,theme:e,code:`const [value, setValue] = useState('Hey @alice, can you look at ');

<TkxMentions
  label="Message"
  options={teamMembers}
  value={value}
  onChange={setValue}
  placeholder="Continue the message..."
/>`,children:s.jsxs(`div`,{children:[s.jsx(n,{label:`Message`,options:l,value:p,onChange:m,placeholder:`Continue the message...`}),p&&s.jsx(`div`,{style:g,children:p})]})}),s.jsx(`hr`,{style:h}),s.jsxs(`div`,{style:{padding:`32px`,borderRadius:12,border:`1px solid ${e.border}`,backgroundColor:e.surfaceAlt},children:[s.jsx(`h3`,{style:{margin:`0 0 16px`,fontSize:15,fontWeight:700,color:e.text},children:`💡 Common Use Cases`}),s.jsx(`div`,{style:{display:`grid`,gridTemplateColumns:`repeat(2, 1fr)`,gap:12},children:[{icon:`💬`,title:`Team Chat`,desc:`Mention colleagues in messages and comments`},{icon:`🎟️`,title:`Issue Trackers`,desc:`Tag assignees and label tickets with #hashtags`},{icon:`📝`,title:`Rich Text Editors`,desc:`Embed user references in documents`},{icon:`📧`,title:`Email Composers`,desc:`Quickly fill To/CC fields from a contact list`}].map(({icon:t,title:n,desc:r})=>s.jsxs(`div`,{style:{display:`flex`,gap:12},children:[s.jsx(`span`,{style:{fontSize:20},children:t}),s.jsxs(`div`,{children:[s.jsx(`p`,{style:{margin:0,fontWeight:600,fontSize:13,color:e.text},children:n}),s.jsx(`p`,{style:{margin:0,fontSize:12,color:e.textMuted},children:r})]})]},n))})]}),s.jsx(`hr`,{style:h}),s.jsxs(`div`,{style:{marginTop:48},children:[s.jsx(`h3`,{style:{fontSize:15,fontWeight:700,color:e.text,marginBottom:16},children:`TkxMentions Props`}),s.jsx(i,{props:c})]})]})}export{d as MentionsPage};