import type { Scene } from './content.ts'
import type { Exchange, Talk, Temper } from './talk.ts'

type Lines = [says: string, kind: string, blunt: string, sly: string]
const talk = (temper: Temper, lines: [Lines, Lines, Lines], good: string, fair: string, lost: string): Talk => {
  const [a, b, c] = lines.map(([says, kind, blunt, sly]): Exchange => ({ says, kind, blunt, sly }))
  return { temper, exchanges: [a, b, c], good, fair, lost }
}

/** Three scenes for every encounter. The key is its main way, then its second. */
export const SCENES: Record<string, readonly [Scene, Scene, Scene]> = {
  'fight-restore': [
    {
      title: 'The burning watchtower', intro: 'Raiders have set the watchtower alight.', prop: 'tower', foe: 'raider',
      ways: {
        fight: { label: 'Drive off the raiders', style: 'pack', done: 'The raiders run for the hills.', deed: 'drove the raiders from the burning watchtower' },
        restore: { label: 'Put out the fires', style: 'rounds', done: 'The fires die. The tower still stands.', deed: 'put out the watchtower fires' },
      },
    },
    {
      title: 'The dark shrine', intro: 'Ghosts circle a shrine whose lamp has gone out.', prop: 'shrine', foe: 'ghost',
      ways: {
        fight: { label: 'Drive off the ghosts', style: 'swift', done: 'They scatter like smoke.', deed: 'chased the ghosts from the dark shrine' },
        restore: { label: 'Relight the lamp', style: 'timing', done: 'The lamp catches. The ghosts bow, and go.', deed: 'relit the lamp at the dark shrine' },
      },
    },
    {
      title: 'The sick ox', intro: 'Wolves are closing in on an ox too ill to stand.', prop: 'ox', foe: 'wolf',
      ways: {
        fight: { label: 'Hold off the wolves', style: 'pack', done: 'The wolves decide on an easier supper.', deed: 'stood between the wolves and a sick ox' },
        restore: { label: 'Treat the ox', style: 'rhythm', done: 'It gets up, and the wolves think again.', deed: 'got a sick ox back on its feet' },
      },
    },
  ],
  'fight-explore': [
    {
      title: 'The bandit camp', intro: 'Bandits are guarding a camp full of stolen goods.', prop: 'camp', foe: 'raider',
      ways: {
        fight: { label: 'Fight the bandits', style: 'pack', done: 'The bandits scatter and leave everything behind.', deed: 'scattered the bandits from their camp' },
        explore: { label: 'Search for the stolen goods', style: 'mounds', done: 'You slip away with everything they stole.', deed: 'slipped out of the bandit camp with all they had stolen' },
      },
    },
    {
      title: 'The stranded ship', intro: 'A ship lies far from any sea. Looters got here first.', prop: 'wreck', foe: 'raider',
      ways: {
        fight: { label: 'Chase off the looters', style: 'swift', done: 'They drop what they were carrying.', deed: 'chased the looters off the stranded ship' },
        explore: { label: 'Look for its log book', style: 'scattered', done: 'The last page says: "The sea left us."', deed: 'pieced together the log of the stranded ship' },
      },
    },
    {
      title: "The great wolf's den", intro: 'One enormous wolf, and a den full of lost things.', prop: 'den', foe: 'wolf',
      ways: {
        fight: { label: 'Face the great wolf', style: 'brute', done: 'It lowers its head and lets you pass.', deed: 'faced down the great wolf' },
        explore: { label: 'Follow the tracks around it', style: 'trail', done: 'You bring out four lost things. It never wakes.', deed: 'crept through the great wolf\'s den without waking it' },
      },
    },
  ],
  'fight-deal': [
    {
      title: 'The toll bridge', intro: 'Thugs are charging travellers to cross.', prop: 'bridge', foe: 'raider',
      ways: {
        fight: { label: 'Fight the thugs', style: 'pack', done: 'The bridge is free to cross again.', deed: 'cleared the thugs off the toll bridge' },
        deal: {
          label: 'Talk down the toll', deed: 'talked your way over the toll bridge',
          talk: talk('gruff', [
            ['Ten coins. Bridge is ours.', 'It must be cold, standing here all day.', 'It is not your bridge.', 'Ten? The last lot asked for five.'],
            ['Say it is not ours. Then whose is it?', 'It belongs to everyone, friend.', 'Whoever fixes it. Third plank is rotten.', 'Mine, actually. I just forgot the papers.'],
            ['Hm. And if we let you by?', 'You would have my heartfelt thanks.', 'I cross. You fix the plank.', 'I will tell everyone the toll is twenty.'],
          ], 'They wave you over, and somebody goes to find a hammer.', 'They grumble, and wave you across for two coins.', '"No toll, no bridge." They fold their arms.'),
        },
      },
    },
    {
      title: 'The debt collector', intro: 'A collector leans on a door, with a very large friend.', prop: 'collector', foe: 'raider',
      ways: {
        fight: { label: 'Fight the bodyguard', style: 'brute', done: 'The collector remembers another appointment.', deed: "beat the debt collector's bodyguard" },
        deal: {
          label: 'Talk the debt down', deed: 'talked a debt down to almost nothing',
          talk: talk('playful', [
            ['Oh good, an audience! They owe me nine silver.', 'They look frightened. Please go gently.', 'Leave them alone.', 'Nine? I heard you lost count at six.'],
            ['Careful, I do love a wager. What do you offer?', 'Could you give them until spring?', 'Three silver. Final offer.', 'Double or nothing: guess what is in my bag.'],
            ['You are fun. My friend here is not fun.', 'He looks tired too, poor man.', 'Take the money and go.', 'He has been smiling since I arrived.'],
          ], 'The collector tears up the page and keeps the joke.', 'The debt is halved. The door stays shut, but someone waves.', '"Nine silver," says the collector, not smiling now.'),
        },
      },
    },
    {
      title: 'The champion', intro: 'A champion in a rope ring takes on all comers.', prop: 'ring', foe: 'raider',
      ways: {
        fight: { label: 'Step into the ring', style: 'brute', done: 'The champion lifts your arm for the crowd.', deed: 'beat the champion in the rope ring' },
        deal: {
          label: 'Offer a different contest', deed: 'talked the champion out of a fight',
          talk: talk('worried', [
            ['Fight me! I mean it. I think.', 'You do not have to do this.', 'You look scared.', 'I would, but I bruise expensively.'],
            ['Everyone comes to see me win. What if I lose?', 'Then you could finally rest.', 'Then you lose. It happens.', 'Lose on purpose. Bet on the other side.'],
            ['Nobody ever asks what I would rather do.', 'What would you rather do?', 'So tell them.', 'I could sell tickets to that answer.'],
          ], 'The champion opens a bakery the next week. The bread is excellent.', 'You arm-wrestle instead, and call it a draw.', 'The champion climbs back into the ring, alone.'),
        },
      },
    },
  ],
  'restore-fight': [
    {
      title: 'The wounded wolf', intro: 'A wounded wolf snarls in the grass. Its pack is close.', prop: 'wolf', foe: 'wolf',
      ways: {
        restore: { label: 'Tend its wound', style: 'rhythm', done: 'It limps off, then looks back once.', deed: 'tended the wounded wolf' },
        fight: { label: 'Fight the pack', style: 'swift', done: 'The pack breaks and runs.', deed: "broke the wounded wolf's pack" },
      },
    },
    {
      title: 'The weeping tree', intro: 'Sap runs like tears from three cuts. Spirits gather.', prop: 'tree', foe: 'ghost',
      ways: {
        restore: { label: 'Bind the cuts', style: 'rounds', done: 'The bark closes. One leaf falls into your hand.', deed: 'bound the cuts of the weeping tree' },
        fight: { label: 'Drive the spirits out', style: 'swift', done: 'The branches stop shaking.', deed: 'drove the spirits from the weeping tree' },
      },
    },
    {
      title: 'The snared stag', intro: 'A stag is caught in a snare. The poachers are coming.', prop: 'stag', foe: 'raider',
      ways: {
        restore: { label: 'Work the snare loose', style: 'timing', done: 'The wire gives. The stag is gone before you stand.', deed: 'freed the snared stag' },
        fight: { label: 'Meet the poachers', style: 'pack', done: 'They leave their snares and their hats.', deed: 'sent the poachers home without their stag' },
      },
    },
  ],
  'restore-explore': [
    {
      title: 'The poisoned well', intro: 'The village well has turned black.', prop: 'well',
      ways: {
        restore: { label: 'Cleanse the well', style: 'rhythm', done: 'The water runs clear.', deed: 'made the poisoned well run clear' },
        explore: { label: 'Follow the muddy tracks', style: 'trail', done: 'They lead to four empty vials. Someone did this.', deed: 'found out who poisoned the well' },
      },
    },
    {
      title: 'The cracked bell', intro: 'The bell that called everyone home has cracked.', prop: 'bell',
      ways: {
        restore: { label: 'Hammer it whole', style: 'timing', done: 'It rings a little lower now. People look up.', deed: 'made the cracked bell ring again' },
        explore: { label: 'Find the missing pieces', style: 'scattered', done: 'All three. One has a name scratched inside.', deed: 'found the missing pieces of the cracked bell' },
      },
    },
    {
      title: 'The sleeping garden', intro: 'Everything in this garden stopped growing at once.', prop: 'garden',
      ways: {
        restore: { label: 'Water each bed', style: 'rounds', done: 'Something green pushes up, yawning.', deed: 'woke the sleeping garden' },
        explore: { label: 'Dig for the cause', style: 'mounds', done: 'Three iron nails, buried on purpose.', deed: 'dug up what was killing the sleeping garden' },
      },
    },
  ],
  'restore-deal': [
    {
      title: 'The fallen mule', intro: "A trader's mule has collapsed under its load.", prop: 'mule',
      ways: {
        restore: { label: 'Nurse the mule', style: 'rhythm', done: 'The mule stands up and tries to eat your sleeve.', deed: 'got the fallen mule back on its feet' },
        deal: {
          label: 'Bargain for the load', deed: "bought the fallen mule's load",
          talk: talk('worried', [
            ['Please, she just lay down. I have to reach town.', 'Breathe. We will sort this out.', 'You overloaded her.', 'Shame. That load is worth less every hour.'],
            ['If I leave the load, I lose the whole season.', 'Then let me carry some of the risk.', 'If you keep it, you lose the mule.', 'I know a buyer. Well, I know me.'],
            ['Would you really take it? All of it?', 'All of it, at what you paid.', 'Yes. Name a price.', 'Most of it. The rest looks cursed.'],
          ], 'A lighter mule, a fair price, and a friend in town.', 'You take half the load. The mule sighs.', 'The trader sits down beside the mule to wait.'),
        },
      },
    },
    {
      title: 'The feverish courier', intro: 'A courier shivers by the road, clutching a sealed letter.', prop: 'courier',
      ways: {
        restore: { label: 'Bring down the fever', style: 'rhythm', done: 'By the time you look round, the courier is running.', deed: 'broke the fever of a courier' },
        deal: {
          label: 'Offer to carry the letter', deed: 'took a letter from a feverish courier',
          talk: talk('gruff', [
            ['Not stopping. Just... sitting.', 'You poor thing, you are burning up.', 'You are ill. You will not make it.', 'Sitting! The famous courier technique.'],
            ['The seal stays shut. That is the job.', 'I would never dream of opening it.', 'Fine. Where does it go?', 'What if it opened itself?'],
            ['And why should I trust you?', 'Because I care what happens to you.', 'You should not. You have no choice.', 'I have a very trustworthy hat.'],
          ], 'You get the letter, the route, and a nod worth more than both.', 'You carry it to the next post. It is heavier than it looks.', 'The courier stands up, sways, and walks on.'),
        },
      },
    },
    {
      title: 'The silent mill', intro: "The miller's wheel has stopped. So has the miller.", prop: 'mill',
      ways: {
        restore: { label: 'Mend the wheel', style: 'timing', done: 'The wheel groans, and turns.', deed: 'set the silent mill turning' },
        deal: {
          label: 'Ask about the flour', deed: 'bargained with the miller of the silent mill',
          talk: talk('playful', [
            ['The wheel is on strike. I respect it.', 'That must be hard for you.', 'Wheels do not strike. It is broken.', 'What are its demands?'],
            ['Shorter hours, and less water. I have flour, though.', 'I would be glad to help you sell it.', 'How much for a sack?', 'Is the flour also on strike?'],
            ['One sack left, and the mice have views on it.', 'Keep it, if you need it.', 'I will take it as it is.', 'I will negotiate with the mice directly.'],
          ], 'The sack is yours. So is an invitation from the mice.', 'You buy the sack. It is mostly flour.', '"We are closed," says the miller, to the wheel.'),
        },
      },
    },
  ],
  'explore-fight': [
    {
      title: 'The open crypt', intro: 'A crypt hangs open. Something moves inside.', prop: 'crypt', foe: 'ghost',
      ways: {
        explore: { label: 'Search the graves', style: 'mounds', done: 'Three old names, brushed clean.', deed: 'brushed three old names clean at the open crypt' },
        fight: { label: 'Fight what guards it', style: 'brute', done: 'The crypt falls silent.', deed: 'silenced what guarded the open crypt' },
      },
    },
    {
      title: 'The humming cave', intro: 'The cave hums one low note. Eyes shine at the back.', prop: 'cave', foe: 'wolf',
      ways: {
        explore: { label: 'Follow the sound', style: 'trail', done: 'Wind, across four hollow stones. You hum it for hours.', deed: 'found out why the cave was humming' },
        fight: { label: 'Clear the cave', style: 'swift', done: 'The eyes go out, one pair at a time.', deed: 'cleared the humming cave' },
      },
    },
    {
      title: 'The fallen star', intro: 'Something fell here last night. Scavengers saw it too.', prop: 'crater', foe: 'raider',
      ways: {
        explore: { label: 'Gather the pieces', style: 'scattered', done: 'Three pieces, still warm. They pull toward each other.', deed: 'gathered the pieces of a fallen star' },
        fight: { label: 'Hold off the scavengers', style: 'pack', done: 'The star stays where it chose to land.', deed: 'kept the scavengers from a fallen star' },
      },
    },
  ],
  'explore-restore': [
    {
      title: 'The broken statue', intro: 'A broken statue lies half buried in moss.', prop: 'statue',
      ways: {
        explore: { label: 'Find the missing pieces', style: 'scattered', done: 'You find all three pieces. It had a kind face.', deed: 'found every piece of the broken statue' },
        restore: { label: 'Repair the statue', style: 'timing', done: 'It stands again, a little crooked.', deed: 'stood the broken statue up again' },
      },
    },
    {
      title: 'The old mosaic', intro: 'A floor picture, with its best parts missing.', prop: 'mosaic',
      ways: {
        explore: { label: 'Dig for the tiles', style: 'mounds', done: 'The missing part was a door. It is drawn open.', deed: 'dug up the lost tiles of the old mosaic' },
        restore: { label: 'Clean what is left', style: 'rounds', done: 'Under the dirt it is mostly blue.', deed: 'brought the colour back to the old mosaic' },
      },
    },
    {
      title: 'The empty nest', intro: 'A great nest has blown down. The eggs rolled away.', prop: 'nest',
      ways: {
        explore: { label: 'Follow the eggs', style: 'trail', done: 'Four eggs, all warm. A shadow circles, and settles.', deed: 'found every egg from the empty nest' },
        restore: { label: 'Rebuild the nest', style: 'rhythm', done: 'Not pretty, but it holds.', deed: 'rebuilt the empty nest' },
      },
    },
  ],
  'explore-deal': [
    {
      title: "The hermit's secret", intro: 'A hermit says something is buried here.', prop: 'hermit',
      ways: {
        explore: { label: 'Dig for it yourself', style: 'mounds', done: 'The hermit was telling the truth.', deed: 'dug up what the hermit had hidden' },
        deal: {
          label: "Ask for the hermit's map", deed: "won the hermit's map",
          talk: talk('gruff', [
            ['Forty years quiet. Then you.', 'You must have been so lonely.', 'I will be quick. What is buried here?', 'Forty-one, by my count.'],
            ['Something I put there. And I had reasons.', 'I am sure they were good ones.', 'Do you want it back?', 'Reasons are my favourite kind of treasure.'],
            ['Knees are gone. Cannot dig.', 'Oh, let me help you, please.', 'I can. Give me the map.', 'I could sell you some knees.'],
          ], 'The map is real. So, very nearly, is the smile.', 'You get half a map. The better half, the hermit says.', 'The hermit goes in and shuts the door.'),
        },
      },
    },
    {
      title: 'The locked chest', intro: 'A tinker swears one of her keys opens this chest.', prop: 'chest',
      ways: {
        explore: { label: 'Look for the real key', style: 'scattered', done: 'It was three keys, worn into one lock.', deed: 'found the real keys to the locked chest' },
        deal: {
          label: 'Haggle for a key', deed: "haggled a key out of the tinker",
          talk: talk('playful', [
            ['Hundred keys, one chest. Feeling lucky?', 'You carry all those yourself? Goodness.', 'Which one is it?', 'Luck is for people without your key ring.'],
            ['Ooh. Go on then, which would you pick?', 'Whichever you would like to part with.', 'The one you keep hiding.', 'The one you just looked at. And now that one.'],
            ['Ha! And what is it worth to you?', 'Whatever seems fair to you.', 'Two coins.', 'Half of whatever is inside. Unless it is bees.'],
          ], 'The key turns. It is not bees. You split it.', 'The key turns. She keeps the hinges, for some reason.', 'She jingles off down the road with all hundred keys.'),
        },
      },
    },
    {
      title: 'The lost pages', intro: "The wind has taken half of a mapmaker's life's work.", prop: 'mapmaker',
      ways: {
        explore: { label: 'Chase the pages', style: 'trail', done: 'All four pages, one of them only slightly eaten.', deed: "chased down the mapmaker's lost pages" },
        deal: {
          label: 'Help redraw them', deed: 'helped a mapmaker redraw the lost pages',
          talk: talk('worried', [
            ['Gone. Eleven years, and one gust.', 'I am so sorry. Sit with me a moment.', 'You should have used a paperweight.', 'On the bright side, less to carry.'],
            ['I could redraw the north, but I forget the rivers.', 'I walked there. I will tell you slowly.', 'There are two. They meet at a mill.', 'Invent some. Who would check?'],
            ['And you would spend your day on this?', 'I would like to see it finished.', 'I have an hour.', 'Only if you name a swamp after me.'],
          ], 'There is a small new hill on the map. It has your name.', 'The north is back. The rivers are nearly right.', 'The mapmaker folds up what is left and says nothing.'),
        },
      },
    },
  ],
  'deal-fight': [
    {
      title: 'The smuggler', intro: 'A smuggler offers you a deal, one hand on a knife.', prop: 'smuggler', foe: 'raider',
      ways: {
        deal: {
          label: 'Hear the offer', deed: 'shook hands with the smuggler',
          talk: talk('gruff', [
            ['You saw nothing. What does that cost me?', 'I only want everyone to be safe.', 'Depends what I saw.', 'Nothing is quite expensive this year.'],
            ['Medicine. For the hill villages. Taxed to death.', 'That is a beautiful thing to do.', 'Then put the knife away.', 'Medicine! And I guessed cheese.'],
            ['Road is watched. I need another way.', 'I will pray that you find one.', 'Go by the ford, after dark.', 'Have you tried being invisible?'],
          ], 'You shake on it. A week later, the villages stop coughing.', 'You shake on it. The knife goes away.', 'The knife stays out. You back away slowly.'),
        },
        fight: { label: "Fight the smuggler's crew", style: 'pack', done: 'The crew leaves faster than it came.', deed: "chased off the smuggler's crew" },
      },
    },
    {
      title: 'The masked rider', intro: 'A masked rider blocks the road, enjoying it enormously.', prop: 'rider', foe: 'raider',
      ways: {
        deal: {
          label: 'Trade words', deed: 'out-talked the masked rider',
          talk: talk('playful', [
            ['Stand and deliver! Or sit. I am not fussy.', 'You seem nice. Is everything all right?', 'Move.', 'Deliver what? I am between parcels.'],
            ['Your purse, your horse, or a good story.', 'I would gladly share my lunch.', 'You get none of those.', 'My horse is a good story. It is also invisible.'],
            ['Oh, I like you. Guess who is under the mask.', 'Someone who could use a friend.', 'I do not care.', 'Another, smaller mask.'],
          ], 'The mask comes off. There IS a smaller mask. You both howl.', 'The rider salutes, and lets you by.', '"Dull!" cries the rider, and takes your second-best hat.'),
        },
        fight: { label: 'Fight the rider', style: 'brute', done: 'The mask falls off. It is the tax inspector.', deed: 'unmasked the masked rider' },
      },
    },
    {
      title: 'The dice table', intro: 'A gambler lost everything to men with loaded dice.', prop: 'gambler', foe: 'raider',
      ways: {
        deal: {
          label: 'Talk the gambler away', deed: 'talked a gambler away from the table',
          talk: talk('worried', [
            ['One more throw. I can win it back.', 'You have had a hard night. Come and sit.', 'The dice are loaded.', 'Of course you can. Can I hold your boots?'],
            ['It was my sister\'s money. All of it.', 'She would rather have you home.', 'Then stop losing it.', 'Tell her you invested in cubes.'],
            ['What would I even say to her?', 'The truth. I can walk with you.', 'Say you lost it.', 'Say you were robbed. It is nearly true.'],
          ], 'You walk to the sister\'s door together. It opens.', 'The gambler gets up, and does not look back.', 'The dice rattle again.'),
        },
        fight: { label: 'Turn over the table', style: 'swift', done: 'Coins everywhere. Every one finds its owner.', deed: 'turned over the crooked dice table' },
      },
    },
  ],
  'deal-restore': [
    {
      title: 'The dying field', intro: 'A farmer wants to sell a field of dying crops.', prop: 'farmer',
      ways: {
        deal: {
          label: 'Make an offer', deed: 'made a farmer an offer for a dying field',
          talk: talk('worried', [
            ['My father cleared this field by hand.', 'He must have loved it.', 'And now it is dying.', 'Then the stones are vintage.'],
            ['If I sell, what do I tell my children?', 'That you chose them over a field.', 'That you needed the money.', 'That it was abducted.'],
            ['You would not just turn it into a road?', 'I would leave the old wall standing.', 'I might.', 'A very small road. For beetles.'],
          ], 'You buy it. The farmer stays, and is paid to.', 'The farmer can start again somewhere else.', 'The farmer shakes your hand and keeps the field.'),
        },
        restore: { label: 'Water the rows', style: 'rounds', done: 'Green shoots, all along the row.', deed: 'brought the dying field back to life' },
      },
    },
    {
      title: 'The leaking ferry', intro: 'A ferryman bails out a boat and pretends not to.', prop: 'boat',
      ways: {
        deal: {
          label: 'Talk about the fare', deed: 'agreed a fare with the ferryman',
          talk: talk('playful', [
            ['Finest boat on the river! Slightly inside it, too.', 'You must be exhausted.', 'It is sinking.', 'I see it comes with its own bath.'],
            ['The fare is six. Seven if you want to arrive.', 'I will pay whatever helps.', 'Two. It leaks.', 'What is the price for half way?'],
            ['Half way is free! It is the rest that costs.', 'Let me help you bail, at least.', 'Three, and I bail.', 'Then I will take two halves, please.'],
          ], 'Two free halves it is. You get only slightly wet.', 'You pay four, and arrive.', 'He pushes off without you, still bailing.'),
        },
        restore: { label: 'Patch the boat', style: 'timing', done: 'Dry feet! He does not know what to do with them.', deed: 'patched the leaking ferry' },
      },
    },
    {
      title: "The old soldier's sword", intro: 'An old soldier wants to sell a rusted sword.', prop: 'soldier',
      ways: {
        deal: {
          label: 'Talk about the sword', deed: "heard the story of an old soldier's sword",
          talk: talk('gruff', [
            ['Sword. Rusted. Four coins.', 'It must hold so many memories.', 'Why are you selling?', 'Does the rust cost extra?'],
            ['Cannot look at it. Cannot bin it.', 'That sounds so very painful.', 'What happened?', 'You could hang it facing the wall.'],
            ['Held a gate with it once. Not all of us walked off.', 'You were so brave, all of you.', 'Tell me their names.', 'And the gate? How is the gate?'],
          ], 'Eleven names. You write down every one. The sword is not for sale.', 'You buy the sword. The soldier does not count the coins.', '"Never mind," says the soldier, and wraps it up again.'),
        },
        restore: { label: 'Clean the sword', style: 'rhythm', done: 'There is a line of names along the blade.', deed: "cleaned the rust from an old soldier's sword" },
      },
    },
  ],
  'deal-explore': [
    {
      title: 'The travelling merchant', intro: 'A merchant has spilled a cart of odd goods.', prop: 'cart',
      ways: {
        deal: {
          label: 'Trade with the merchant', deed: 'out-traded the travelling merchant',
          talk: talk('playful', [
            ['Everything half price! It was double this morning.', 'Oh no, did you lose very much?', 'What is actually worth buying?', 'Then this morning I saved a fortune.'],
            ['A sharp one! This jar holds the last of summer.', 'How lovely. You must treasure it.', 'It is an empty jar.', 'Is it full price in winter?'],
            ['For you, a trade. What is in your pockets?', 'You may have anything I own.', 'Nothing for sale.', 'A hole. Barely used, one careful owner.'],
          ], 'You swap a hole for the last of summer. You are both sure you won.', 'You leave with a jar. It might be empty.', 'The merchant packs up, muttering about pockets.'),
        },
        explore: { label: 'Look for the lost goods', style: 'scattered', done: 'You bring back all three. The merchant beams.', deed: "found all of the merchant's lost goods" },
      },
    },
    {
      title: 'The fortune teller', intro: 'A fortune teller has lost three cards, and her nerve.', prop: 'tent',
      ways: {
        deal: {
          label: 'Sit for a reading', deed: 'had a fortune told, and told one back',
          talk: talk('worried', [
            ['I drew the same card for everyone today. The storm.', 'That must have frightened you.', 'Cards are paper.', 'Is it a big storm, or a flattering one?'],
            ['What if it is my card, and not theirs?', 'Then you should not face it alone.', 'Then bring a coat.', 'Then charge yourself double.'],
            ['Would you draw for me? I cannot look.', 'Of course. Hold my hand.', 'Fine. Give me the deck.', 'I will, but I cheat.'],
          ], 'You turn it over. The harvest. She laughs until she cries.', 'You draw the road. "That one is yours," she says.', 'She closes the tent. Far off, there is thunder.'),
        },
        explore: { label: 'Dig for the lost cards', style: 'mounds', done: 'The sun, the fool, and the road.', deed: "dug up the fortune teller's lost cards" },
      },
    },
    {
      title: 'The missing goats', intro: 'A goatherd will pay for news of four missing goats.', prop: 'goat',
      ways: {
        deal: {
          label: 'Agree a price first', deed: 'struck a bargain with the goatherd',
          talk: talk('gruff', [
            ['Goats. Four. Seen them?', 'You must be worried sick.', 'No. What do you pay?', 'Were they wearing anything unusual?'],
            ['Coin a goat. Cheese if you are slow.', 'I would do it for nothing.', 'Two coins, and the cheese.', 'And how much for a very convincing dog?'],
            ['Hm. You know goats?', 'I love all animals.', 'I know they come back for salt.', 'Socially, yes.'],
          ], 'You put out salt. Four goats, two coins, and a whole cheese.', 'A coin a goat. You find two by dinner.', 'The goatherd walks off, whistling at nothing.'),
        },
        explore: { label: 'Track the goats', style: 'trail', done: 'Four goats, one roof. Nobody will explain the roof.', deed: 'tracked down four missing goats' },
      },
    },
  ],
}
