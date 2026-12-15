// Short, searchable instructions shared by the client and the offline CLI.
// The first line is an answer in its own right. Search hints never reach an agent.
export const topics=[
 {id:'drawer',group:'Intake',title:'Start with one drawer',icon:'inbox',figure:'drawer',
  answer:'Choose Quick add → Whole box to keep a photo and tag several things in place.',
  steps:[
   'Check the inventory name. Photograph the drawer from above and choose its parent location. Give the drawer a short, recognizable name.',
   'Choose Save & tag items → Tag several. Tap each group once, then review the pins. Type a name to check for existing stock.',
   'Use match to pin or move an existing item. Leave New record for new stock. Check counts, skip uncertain pins and choose Review changes → Confirm & save.'
  ],
  tip:'In a hurry? Save only keeps the whole photo. For an existing drawer, open its photo to tag it or use One item with that location.',
  phrases:['drawer intake','catalog a whole box','photograph many objects','get started first inventory','scan the contents of a bin','picture of a shelf','take a picture of all items on phone','photo intake whole drawer'],
  links:['batch','photos','home']},
 {id:'batch',group:'Intake',title:'Add a batch quickly',icon:'plus',
  answer:'In Quick add → One item, pick a location once. Save & next keeps it selected.',
  steps:[
   'Choose a location or create one with New container. Enter a name or take a photo. Set the quantity for identical pieces.',
   'Choose Save & next. Repeat for the next group. Pick Done and review the batch when you finish.',
   'Use Needs a name for photo-only records. You can fill in prices, categories and individual labels later.'
  ],
  tip:'Photo batch saves one record per shot. Only the first shot uses your starting name and quantity.',
  phrases:['bulk add lots quickly','enter items in a row','capture now sort later','rapid entry','multiple records','save next','unnamed items'],
  links:['drawer','labels','categories','fields']},
 {id:'photos',group:'Intake',title:'Tag a photo or cut out an item',icon:'camera',
  answer:'Use Tag several on a container photo. Open an individual record and choose Cut out to remove its background.',
  steps:[
   'Tap objects or try Find shapes. Read QR looks for existing stickers in the picture.',
   'Type a name. Use match to pin stock already here or move it from another location. Open New record to see other matches or Combine with for repeated pieces.',
   'Choose Review changes, then Confirm & save. For a cleaner Canvas, try Cut out on the saved item and compare it with the original.'
  ],
  tip:'Frame adjusts a crop. For a single pin, choose Match existing. Suggest items → Analyze on Mac is optional.',
  phrases:['image recognition','identify parts automatically','background removal','mask silhouette','tag several pins','find shapes','camera crop','object detection','combine duplicates'],
  links:['drawer','batch','search']},
 {id:'home',group:'Organize',title:'Find a home for loose items',icon:'map-pin',
  answer:'Open To put away for loose items and temporary trays. Compare nearby stock before choosing a home.',
  steps:[
   'If the queue is hidden, turn on Workspace → Tools → Intake queues.',
   'Open To put away. Check the suggested homes, browse another container or scan its sticker.',
   'Confirm the destination and quantity. Follow the item’s location path to check the result.'
  ],
  tip:'For a pile you plan to sort later, select Temporary sorting tray during Whole box intake.',
  phrases:['where should i put this','put things away','sorting tray','organize a pile','no location unplaced','suggest a storage spot','tidy up'],
  links:['drawer','move','outline']},
 {id:'move',group:'Organize',title:'Move part of a group',icon:'arrow-right',figure:'move',
  answer:'Open the item → Move, then choose the new container and how many units to take.',
  steps:[
   'Check how many are available. Choose the destination or scan its label.',
   'Enter the quantity to move. A partial move leaves the original record and sticker with the remaining units.',
   'Confirm the move. Check both locations or open Timeline to see the change.'
  ],
  tip:'You can also hold and drag a card to a container or breadcrumb. Confirm the quantity before putting it away.',
  phrases:['split a stack','transfer some units','take four of eight','pack half into my backpack','divide quantity','drag and drop','relocate items'],
  links:['labels','undo','home']},
 {id:'categories',group:'Organize',title:'Organize categories and filters',icon:'tags',
  answer:'Choose All items → Categories to manage groups, subcategories, icons and colors.',
  steps:[
   'Open an item and use Edit to choose a category. The plus button adds a new group while keeping your draft.',
   'Add a subcategory and item type when they help distinguish similar records. Select several cards in All items to categorize them together.',
   'Choose a category above the results. Open Filters to narrow the list by status or place. Clear filters to return to the full inventory.'
  ],
  tip:'A category describes what an item is. A location records where it belongs. Changing one leaves the other intact.',
  phrases:['category management','create new category','classification taxonomy','subcategory item type','assign colour icon','filter group by status place','bulk categorization'],
  links:['search','batch','home']},
 {id:'labels',group:'Organize',title:'Print or assign QR codes',icon:'qr-code',
  answer:'QR label prints the current record. Assign QR codes gives individual units their own records.',
  steps:[
   'Use one label for a shared stock of interchangeable pieces. Scan QR also accepts the number typed by hand.',
   'When condition matters per unit, use Assign QR codes on a group. Enter the stickers you have ready.',
   'Review the separate items. Unlabelled units stay grouped. The group label retires when the last unit is assigned.'
  ],
  tip:'Short location labels like A1 are optional. The letter and number mean whatever helps you find the shelf.',
  phrases:['stickers barcode','label printer','individual serial numbers','number each battery','label cells later','label all batteries separately','separate items','short label address','what does d1 r1 a1 mean'],
  links:['return','move','batch']},
 {id:'minimum',group:'Stock',title:'Set minimum stock',icon:'package-open',figure:'minimum',
  answer:'Open an item → Minimum → Minimum stock. Enter a whole number and choose Save fields.',
  steps:[
   'Find Minimum beside Owned, Available and On loan. Fields & value opens the same setting.',
   'Set the lowest total you want to keep on this record. The count includes units on loan. Leave it blank or set zero to switch the warning off.',
   'Open Overview → Below minimum to check low items. Request refill when you decide to restock.'
  ],
  tip:'At a minimum of 4, the warning starts at 3. Reaching the threshold never places an order.',
  phrases:['where do i set the minimum','minimum stock threshold','warn me before i run out','low stock alert','running low warning','restock reminder','reorder point','replenishment threshold','tell me when supplies get scarce','how few are left','heads up when supplies get low','stock almost depleted','inventory depletion','when should i buy more','low supplies notification','restocking reminder'],
  links:['refill','buy','tools']},
 {id:'refill',group:'Stock',title:'Request or record a refill',icon:'shopping-basket',
  answer:'Open the item or scan its label. Choose Request refill, then Low or Empty.',
  steps:[
   'Choose Low to keep the current number. Empty sets the available count to zero. Mark the request urgent if needed.',
   'Review the request on the buy list. Repeating the request updates the existing entry.',
   'When stock arrives, use Record refill and enter the new total here. For an open purchase use its check-in flow instead.'
  ],
  tip:'A minimum is a warning. A refill is an explicit request. Only receiving or counting supplies updates the replenished stock.',
  phrases:['request refill','supplies used up','out of stock','empty container','buy again urgently','consumables','record refill new total','replenish supplies'],
  links:['minimum','buy','labels']},
 {id:'buy',group:'Stock',title:'Order and receive in parts',icon:'package',figure:'buy',
  answer:'Order from the buy list. Check in only the units you actually received.',
  steps:[
   'Enable Buying in Workspace → Tools. Keep wishes separate until you decide to buy.',
   'Compare sources and order the quantity you need. Add shipment details to track parcels separately.',
   'Choose the parcel or order, confirm the delivered quantity and choose a destination. The balance stays outstanding.'
  ],
  tip:'Only a check-in changes stock. Count what arrived before confirming.',
  phrases:['purchasing procurement','wishlist buy list','partial delivery','track shipment parcel','order arrived','receive some items','source supplier price','backorder'],
  links:['refill','projects','undo']},
 {id:'borrow',group:'Stock',title:'Lend, borrow and return',icon:'hand-heart',
  answer:'Choose Lend for things you own. Use Borrowing → Add borrowed item for something someone lent you.',
  steps:[
   'Enter the person, quantity and any dates you know. For an existing incoming record choose Mark as borrowed.',
   'Open Borrowing to see the two directions separately. Select the duration to correct a start date.',
   'Record how many came back or use Return to owner for incoming items. A partial return keeps the loan open for the remainder.'
  ],
  tip:'A loan records who has it. Mark missing is for things you cannot locate.',
  phrases:['who has my tools','loaned to a friend','borrow from someone','overdue return','return to owner','return borrowed tool','lender due date','people container','give it back','when was it lent','lending equipment','see my loans'],
  links:['missing','move','tools']},
 {id:'missing',group:'Find',title:'Find a missing item',icon:'search',figure:'missing',
  answer:'Choose Mark missing on the item. Lost and found keeps its intended home and a list of places to check.',
  steps:[
   'Enter how many are missing and an optional last-seen note. The units leave available stock.',
   'Open Lost and found → Places to check. Previous moves and related items give you leads. You can also draft a question for a connected agent.',
   'Choose Mark found for the amount you recovered. Confirm the saved home, choose another location or select Later.'
  ],
  tip:'Found units wait for Confirm put-away before they become available again.',
  phrases:['lost and found','cannot locate it','misplaced something','where did i leave it','track down missing tools','places to check','mark found put away'],
  links:['search','return','agent']},
 {id:'search',group:'Find',title:'Search by name or function',icon:'search',
  answer:'Press S or / to search by text, a model or the number on a label.',
  steps:[
   'Try a use or component type. Direct matches come first. Related parts can show a useful connection even when the item has a different name.',
   'Look at the reason before choosing a suggestion. For example, ADXL326 is an accelerometer related to an IMU.',
   'Save a useful connection or hide a bad one. Workspace → Search controls related results and local word similarity.'
  ],
  tip:'Related suggestions are separate from exact counts. They do not add stock.',
  phrases:['semantic fuzzy search','find by description','similar words synonym','alias tags','imu accelerometer sensor','inventory search keyboard','teach suggested matches'],
  links:['outline','missing','tools'],jump:'search'},
 {id:'outline',group:'Find',title:'Explore Atlas with the keyboard',icon:'layers',figure:'outline',
  answer:'Open Atlas → Outline for the expandable location tree and a copyable Markdown list.',
  steps:[
   'Use up and down to move between rows. Right expands or enters a branch. Left folds it or returns to its parent.',
   'Use Space to toggle a branch and Enter for details. Follow the path above the rows to go up a level.',
   'Copy Markdown includes the visible branches, including rows below the screen. Clear a search to restore your folds.'
  ],
  tip:'Try Photos, Canvas, Graph, Grid or Spaces to view the same records spatially.',
  phrases:['container hierarchy','parent folder breadcrumb','where is it stored','tree view outline','map graph grid canvas','keyboard navigation','copy markdown list'],
  links:['move','search','backup']},
 {id:'return',group:'Find',title:'Prepare a return sticker',icon:'qr-code',
  answer:'Choose QR label → Make a return label to prepare a sticker for someone who finds an item.',
  steps:[
   'Choose a public item name, a message and a contact route. Enter a separate HTTPS site you control. Check the preview and save privately.',
   'Download the finder ZIP. Only that single page belongs on the separate site. Partfold never publishes it. Keep the full inventory ZIP private.',
   'Check the exact address on a phone. Compare both sizes with Save A4 test sheet before printing a sticker.'
  ],
  tip:'After an edit or retirement in Data & backups → Return labels, replace or remove any hosted page yourself.',
  phrases:['finder page','public return link','lost property QR','vinyl sticker','contact owner','retire return label','scan returned item'],
  links:['labels','missing','backup']},
 {id:'fields',group:'Records',title:'Save prices, specs and files',icon:'sliders-horizontal',
  answer:'Choose Fields & value for numbers and specifications. Use Notes for text, images and datasheets.',
  steps:[
   'Enter the purchase price, replacement cost, estimated value or expected resale per unit. Leave unknown amounts blank.',
   'Choose Add a field to store a property such as brand or range. Save fields.',
   'Open Notes for a written note or Files & links. Confirm that your attachment opens on the record.'
  ],
  tip:'An asking price is an estimate. Use Record sale only when the item has actually sold.',
  phrases:['custom fields properties','price cost value worth','brand model specification','attach pdf datasheet','notes pictures attachments','resale price','how much did i pay','original purchase price'],
  links:['units','currency','resale','backup']},
 {id:'resale',group:'Records',title:'List an item or record a sale',icon:'tag',
  answer:'Open Fields & value, choose To list under resale status and add an expected resale amount.',
  steps:[
   'Enable Resale in Workspace → Tools if you want a separate list. Keep the listing link with the item.',
   'Once sold, choose Record sale. Enter the number sold, the price per unit and the date.',
   'Check the sale in Resale. A partial sale keeps the remaining units. Selling the last unit retires its local return link.'
  ],
  tip:'Partfold tracks the listing and the sale. You handle the actual transaction and any hosted return page separately.',
  phrases:['sell second hand','list for sale','sold price','selling proceeds','online listing','resale status'],
  links:['fields','return','undo']},
 {id:'projects',group:'Records',title:'Keep parts together by project',icon:'folder',
  answer:'Choose Link project on an item. A project can group parts stored in different places.',
  steps:[
   'If necessary, enable Projects in Workspace → Tools.',
   'Choose an existing project or New project and link the item. Repeat for other projects using the same part.',
   'Open Projects to review linked stock, requests and purchases. The original storage paths stay intact.'
  ],
  tip:'Use Move when a part physically changes location.',
  phrases:['attach to a project','project list','bill of materials','which build used this part','project costs'],
  links:['buy','move','tools']},
 {id:'undo',group:'Records',title:'Review history or undo',icon:'history',
  answer:'Open Timeline on the record. To reverse a change, choose Activity → History → Undo.',
  steps:[
   'Find the change by item and time. Check which quantities, locations or other records it affected.',
   'Read the proposed reversal. Choose Reverse if the result matches what happened.',
   'Check the item and its home. If newer changes conflict, review those changes before trying again.'
  ],
  tip:'A reversal adds another event. History stays available for inspection.',
  phrases:['rollback mistake','undo last move','deleted by accident','recover record','activity log','changes timeline','previous locations','history of the containers it has been in','where has this been stored','get back something deleted','accidentally removed','reverse a change'],
  links:['move','backup','missing']},
 {id:'currency',group:'Workspace',title:'Set currency or price format',icon:'sliders-horizontal',jump:'currency',
  answer:'Choose Workspace → Currency → Inventory currency. Select EUR for euros.',
  steps:[
   'Check which inventory is open. The selected currency applies to every item, purchase, sale and export in it.',
   'Review the affected amounts. Confirm only if the existing numbers were entered in the new currency.',
   'To change how decimals and symbols look on this device, use Price display.'
  ],
  tip:'Changing the currency keeps the numbers as entered. No exchange rate is applied.',
  phrases:['eur euros usd dollar','change currency','money format','decimal comma symbol','currency settings','pounds sterling'],
  links:['fields','units']},
 {id:'units',group:'Workspace',title:'Choose measurement units',icon:'ruler',jump:'units',
  answer:'Choose Workspace → Units for Metric or Imperial. Advanced units lets you mix them.',
  steps:[
   'Choose the default system on this device. Override a specific measurement such as length or mass if needed.',
   'Open the item → Fields & value → Add a field → Measurement. Enter the value and the unit you measured.',
   'Check the preferred and original readings on the item. Use Unit of measure for the way you count stock.'
  ],
  tip:'Display settings leave stored measurements and inventory counts unchanged.',
  phrases:['imperial metric system','inches centimeters','weight length mass volume area temperature','measurement conversion','celsius fahrenheit'],
  links:['fields','currency']},
 {id:'overview',group:'Workspace',title:'Read the inventory overview',icon:'layout-dashboard',
  answer:'Turn on Overview in Workspace → Tools. Open it for urgent tasks, a storage map and value totals.',
  steps:[
   'Start with Needs attention. Choose a task such as Below minimum to open the relevant records.',
   'Use the storage map to enter a location. Check the current filters before comparing item counts.',
   'Select a value total to inspect its contributing items. Check how many records have a price before relying on a total.'
  ],
  tip:'Inventory value includes your units on loan and excludes items you borrowed from someone else.',
  phrases:['dashboard statistics','total inventory value','storage map','needs attention','overview graphs','what is everything worth','urgent tasks'],
  links:['minimum','fields','tools']},
 {id:'tools',group:'Workspace',title:'Show a hidden tool',icon:'sliders-horizontal',jump:'tools',
  answer:'Open Workspace → Tools to choose shortcuts for this inventory.',
  steps:[
   'Enable the view you want, such as Overview, Intake queues, Lost and found, Buying or Agent review.',
   'Show all displays every shortcut. Essentials keeps the list short. Hidden views keep their data.',
   'If you need extra room, collapse the navigation and hover over the edge or open the menu to see it again.'
  ],
  tip:'Choose Display for appearance and spacing. Use Search for related parts.',
  phrases:['enable disable modules features','cannot see sidebar menu','show all shortcuts','hidden tab overview','no records displayed page empty','change settings','preferences customize','plugins settings','essentials navigation'],
  links:['display','search','agent']},
 {id:'display',group:'Workspace',title:'Change theme and spacing',icon:'layers',jump:'display',
  answer:'Choose Workspace → Display to adjust how this browser looks.',
  steps:[
   'Choose a theme. Check a photo card and a text-heavy screen in your usual light.',
   'Try Compact spacing to fit more on screen. Switch it off for more space between controls.'
  ],
  tip:'Your appearance choices are local to this browser.',
  phrases:['dark mode light appearance','color accent palette','visual design theme','density compact spacing','interface layout'],
  links:['tools','units']},
 {id:'backup',group:'Files & access',title:'Export or restore a ZIP',icon:'file-down',figure:'backup',
  answer:'Use the inventory switcher → Data & backups → Download ZIP to keep a complete portable copy.',
  steps:[
   'Check the inventory name before downloading. Keep the ZIP private and store it separately from the original.',
   'Unzip it. Open index.html for offline search or Outline.md for the hierarchy. Follow links to notes, photos and attachments.',
   'To bring a copy back, use Restore as a new inventory and select the original ZIP. Check the name and totals before using the copy.'
  ],
  tip:'A restored copy is separate. Use the same live folder if two devices should see each other’s changes.',
  phrases:['backup archive export','download portable zip','restore import copy','transfer to another device','offline html csv markdown files','recover data'],
  links:['folder','outline','undo']},
 {id:'folder',group:'Files & access',title:'Use the same folder on two devices',icon:'folder',
  answer:'Open the same live inventory on both devices and keep Partfold running on the Mac.',
  steps:[
   'Use the inventory switcher to check the folder. Browser-only inventories and restored copies stay on their device.',
   'In the live folder, open Folder & sync status. Choose Open on phone and connect through Tailscale. Check the same inventory name there.',
   'For linked Markdown folders, open Start here.md in a text editor or Obsidian. Save supported edits and check sync status for warnings.'
  ],
  tip:'The example folder is for practice. Check the inventory name again before logging real possessions.',
  phrases:['phone sync mac','shared live folder','obsidian notes files','connected devices','inventory on a different device','browser storage','changes missing on phone','real time updates'],
  links:['tailscale','backup','agent']},
 {id:'tailscale',group:'Files & access',title:'Phone access with Tailscale',icon:'qr-code',
  answer:'HTTPS encrypts the connection. Tailscale Serve keeps the address private to your network. Partfold also checks your Tailscale account.',
  steps:[
   'Install Tailscale on both devices. Use the same account and connect to the same Tailscale network.',
   'On the Mac, open Start Partfold.command. Keep the Mac awake and leave that window open.',
   'Select a live folder on the Mac. Click its name → Open on phone. Scan the code with your phone camera or use Copy link for another computer.'
  ],
  tip:'You don’t need a Partfold account. Leave Funnel and port forwarding off. The Mac hosts live folders. Browser copies stay separate.',
  phrases:['tailscale setup','open on phone','set up phone','connect my iphone','private https','private link','tailnet','waiting for your mac','scan qr code phone','connect laptop','android access'],
  links:['folder','agent','backup']},
 {id:'agent',group:'Files & access',title:'Ask a connected agent',icon:'list-checks',
  answer:'In a live folder, choose Ask agent when a listener is connected. Review your question before sending.',
  steps:[
   'On your phone, open the live folder over Tailscale and choose Workspace → Help → Ask agent.',
   'A trusted program on the Mac must already be listening for questions. Partfold cannot start a stopped agent or wake a sleeping Mac.',
   'Check the listener name and edit the message. Only the text you explicitly send is included with your question.',
   'Read the plain-text reply as advice. For inventory changes, check suggestions separately in Agent review.'
  ],
  tip:'The Mac clears pending questions on disconnect. Replies expire after ten minutes. A connected program may keep what it receives.',
  phrases:['ask ai assistant','agent connection help','review suggestions','cli listener','large language model','agent offline disconnected','wake an agent from phone','access agents from phone'],
  links:['tailscale','folder','tools','missing']}
]
export const guideById=new Map(topics.map(topic=>[topic.id,topic]))
