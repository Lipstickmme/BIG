/** The online training is one short video, then a few questions. `right` is the place of the correct answer, and is never sent to workers. */
export interface Question { id: string; question: string; answers: string[]; right: number }
export const MAX_QUESTIONS = 10, ANSWERS = 3;
/** Kept with the passed questions once someone has watched to the end, so no question may use it as its id. */
export const WATCHED = 'video';

/** The words of public/video/training-1.mp4. A new video needs a new file name, because phones keep the old one for a week. */
export const VIDEO = { file: 'video/training-1.mp4', picture: 'video/training-1.jpg', size: '4.4 MB', length: '2-minute', words: [
  ['Your job', 'Pick a job on the map. The meeting point then shows under Me. When you arrive, open Me, and tap “I am here”.'],
  ['Be on time', 'Come 15 minutes early. Check your route the day before, and keep money for transport. If you cannot come, tap “Leave job” early, so someone else can take your place. If you do not show up, you do not get paid.'],
  ['Look the part', 'On the day, you are the face of the business. Come clean and neat, and wear the shirt or cap you are given. Smile, face the street, and hold the banner straight. Keep your phone away while you work. No alcohol, no smoking, and no arguments.'],
  ['Talk to people', 'Greet people first. Then say what the business offers, in one short sentence. If you do not know a price, say so, and show them who to ask. Never ask anyone for money, or for their bank details.'],
  ['Stay safe', 'Stay off the road, drink water, and rest in the shade. If a fight starts, move away first. Then tell us, under Help and support. In an emergency, call 112.'],
  ['Be fair', 'Respect everyone. Nobody may touch you, insult you, or pressure you. Ask people before you film them. At a political campaign, you are paid to campaign, never to vote.'],
  ['Get paid', 'After the job, the customer confirms who came. Then we send your pay to your bank account, once your ID and face are checked.'],
] };

/** Our draft. The team edits it in the Team desk, and the saved version wins. */
export const DRAFT_QUESTIONS: Question[] = [
  { id: 'here', right: 1, question: 'What do you do when you arrive at the meeting point?', answers: ['Wait for someone to call me', 'Open Me and tap “I am here”', 'Start work, and check in the next day'] },
  { id: 'leave', right: 2, question: 'You fall sick the night before a job. What should you do?', answers: ['Say nothing and stay at home', 'Send a friend in my place', 'Tap “Leave job”, so someone else can take it'] },
  { id: 'price', right: 1, question: 'Someone asks for a price you do not know. What do you say?', answers: ['I guess a price', 'I say I do not know, and show them who to ask', 'I tell them it is free'] },
  { id: 'fight', right: 2, question: 'A fight starts near your crew. What do you do first?', answers: ['Film it', 'Try to stop it', 'Move away to somewhere safe'] },
  { id: 'film', right: 0, question: 'You want to film a customer. What comes first?', answers: ['I ask them if it is fine', 'I film quickly, before they notice', 'I post it, then tell them'] },
];
