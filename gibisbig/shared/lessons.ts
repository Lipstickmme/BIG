/** A short lesson with one question. `right` is the place of the correct answer, and is never sent to workers. */
export interface Lesson { id: string; title: string; text: string; question: string; answers: string[]; right: number }
export const MAX_LESSONS = 12, ANSWERS = 3;

/** Our draft, written from the rules of the app. The team edits it in the Team desk, and the saved version wins. */
export const DRAFT_LESSONS: Lesson[] = [
  { id: 'job', title: 'How a job works', right: 1,
    text: 'You pick a job on the map and choose what you want to do. Once you join, the meeting point shows under Me.\n\nOn the day, open Me when you arrive and tap “I am here”. After the campaign the customer confirms who came.\n\nWe send your pay to your bank account after the job, once your ID and face are checked.',
    question: 'What do you do when you arrive at the meeting point?', answers: ['Wait for someone to call me', 'Open Me and tap “I am here”', 'Start work and check in the next day'] },
  { id: 'time', title: 'Come on time', right: 2,
    text: 'Plan to arrive 15 minutes early. Check the route the day before and keep money for transport.\n\nIf you cannot come, open Me and tap “Leave job” as soon as you know, so that someone else can take the place.\n\nIf you join a job and do not come, you are not paid and your place goes to someone else.',
    question: 'You fall sick the night before a job. What should you do?', answers: ['Say nothing and stay at home', 'Send a friend in my place', 'Tap “Leave job” so someone else can take it'] },
  { id: 'look', title: 'Look and act the part', right: 0,
    text: 'For those hours, you are the face of the customer’s business. Come clean, in comfortable shoes, and wear the shirt or cap you are given.\n\nSmile, face the street, and keep the banner straight so people can read it. Keep your phone away while you work.\n\nDo not drink alcohol, smoke or argue with anyone while you are on a job.',
    question: 'How should you hold a banner?', answers: ['Straight and facing the street, so people can read it', 'Folded, until the customer comes', 'With one hand, so I can use my phone'] },
  { id: 'talk', title: 'Talk to people well', right: 1,
    text: 'Greet first, then say what the business offers in one or two short sentences. If someone is not interested, thank them and let them go.\n\nOnly say what the customer told you. If you do not know a price or a date, say so and point them to the business.\n\nNever ask people for money or for their bank details.',
    question: 'Someone asks for a price you do not know. What do you say?', answers: ['I guess a price', 'I say I do not know, and show them who to ask', 'I tell them it is free'] },
  { id: 'safe', title: 'Stay safe', right: 2,
    text: 'Stand off the road and never block traffic. Drink water, and rest in the shade when it is hot.\n\nIf a place feels dangerous, or a fight or a crowd starts, leave first. Then tell the person in charge and write to us under Help and support. No campaign is worth getting hurt for.\n\nIn an emergency, call 112.',
    question: 'A fight starts near your crew. What do you do first?', answers: ['Film it', 'Try to stop it', 'Move away to somewhere safe'] },
  { id: 'fair', title: 'Be fair and respectful', right: 0,
    text: 'Treat everyone with respect. Nobody may touch, insult or pressure you, and you may not do it to others. If it happens, tell us under Help and support.\n\nAsk people before you photograph or film them.\n\nAt a political campaign you are paid to campaign, never to vote for anyone. Do not offer or take money for a vote.\n\nKeep surprise celebrations secret until they happen.',
    question: 'You want to take a photo with a customer in it. What comes first?', answers: ['I ask them if it is fine', 'I take it quickly before they notice', 'I post it, then tell them'] },
];
