// An explicit per-container choice is portable. Automatic symbols come
// from this location's own name and type, never from its current contents.
export const symbols=[
 ['box','Box'],['backpack','Backpack'],['archive','Drawer'],['inbox','Tray'],
 ['cable','Wires'],['briefcase-business','Case'],['wrench','Tools'],['cpu','Electronics'],
 ['house','Home'],['door-open','Room'],['layers','Shelf'],['warehouse','Workshop'],
 ['luggage','Suitcase'],['printer','Printer'],['battery-full','Batteries'],['camera','Camera']
]
const choices=new Set(symbols.map(([name])=>name))
export const chosenSymbol=r=>choices.has(r?.properties?.partfold_icon)?r.properties.partfold_icon:''
const automatic=[
 [/\b(backpack|rucksack|daypack)\b/,'backpack'],
 [/\b(drawer|drawers|cabinet)\b/,'archive'],
 [/\b(tray|inbox)\b/,'inbox'],
 [/\b(wire|wires|cable|cables|cords)\b/,'cable'],
 [/\b(battery|batteries)\b/,'battery-full'],
 [/\b(tool|tools|toolbox)\b/,'wrench'],
 [/\b(printer|printing)\b/,'printer'],
 [/\b(camera|lens|photo)\b/,'camera'],
 [/\b(electronics|electronic)\b/,'cpu'],
 [/\b(room|bedroom|office|kitchen|livingroom)\b/,'door-open'],
 [/\b(shelf|shelves|rack)\b/,'layers'],
 [/\b(workshop|garage|warehouse)\b/,'warehouse'],
 [/\b(home|house|apartment)\b/,'house'],
 [/\b(luggage|suitcase)\b/,'luggage'],
 [/\b(case|bag|kit)\b/,'briefcase-business']
]
export function boxIcon(r){
 const chosen=chosenSymbol(r)
 if(chosen)return chosen
 if(r?.tray)return 'inbox'
 const text=[r?.name,r?.type].join(' ').toLowerCase()
 return automatic.find(([pattern])=>pattern.test(text))?.[1]||'box'
}
export function setContainerIcon(r,value){
 if(!r.box||value!==''&&!choices.has(value))throw Error('Choose a container icon from the list.')
 const properties={...r.properties}
 if(value)properties.partfold_icon=value
 else delete properties.partfold_icon
 if(Object.keys(properties).length)r.properties=properties
 else delete r.properties
}
