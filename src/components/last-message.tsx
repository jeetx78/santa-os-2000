"use client";
const MESSAGE = `You know, we meet so many people everyday and yet sometimes we stumble upon a person who briefly makes us feel like a 'person'. She walks alongside you and always make sure that you're not left behind and even if you are, she would feel your sudden absence..turn around and then look at you with such strange longing that you would immediately leave behind your "fear of being been" and you would walk towards her with feelings you thought you were incapable of experiencing.

You will make little mistakes and she will notice them and then make you notice them by saying things which would make your soul smile and your face would suddenly forget to carry any kind of anxiety...

Her silly jokes about your silliness would give your imperfections some room to breathe and if you will secretly look into her eyes, you will find a glimpse of your reflection...and you will realize that she finds you beautiful

You can't remember the last time you felt beautiful by merely talking to a person. But she never stops intimidating you. She always has something to say...even when she isn't saying anything. Gradually your words start comforting each other in a way that both of you no longer can feel the newness of your brief communion. You start behaving as if you had known her for years and she starts entering the warmth of your presence by revolting against your stupid doubts regarding affection and being loved by someone.

It's like they say, "She holds you without holding you."

You keep talking without the intention to prove anything to her, for you could no longer feel the fear of looking like a stupid man because she isn't just looking at you...but she wants to see through you. She wants to understand the anomaly of your weirdly comfortable company. So she talks to you and there's not a single moment when you accidentally disassociate...You become selfish and self-aware and feel this feeling scratching over your shoulder, telling you that
"She wants to be here. Don't worry. Don't think too much. Listen to her carefully and say whatever your heart tells you to say. Let it happen. You're here only and nowhere else. Stay with her. Talk to her."
And you talk to her and she talks to you. Talking becomes a medium to eventually discover a new language...The language of intangible gestures...which resides between the meaning of your words and the intention of your actions. You can now feel the weight of her gaze at your skin when you're not looking at her.

You are still talking to her even when you are not talking to her...You feel sad being with her because both of you have to go back home. Now you realize that leaving her would be more sad than being with her. But she seems to be enjoying...seeing you in that bittersweet state of strange longing.

Your cab will come in two minutes but you want it to cancel on you. You want the universe to become unlucky for you so that you could be fortunate enough to spend more time with her. So that you could talk to her more...tell her more bad jokes, laugh at her silly double meaning one liners.

As the cab arrives, you realize you want to stay. Both of you are looking at each other with this age old restless longing. You ask her, "Should I or I shouldn't..." to which she replies with a heartbreaking smile..."You should."

You kiss her and she kisses you back for those 5½ seconds. You move back. You're both silent...and your eyes are saying the same thing her eyes are saying to yours..."Thank you for talking to me."

And then you leave. She stays.`;
export default function LastMessage({onClose}:{onClose:()=>void}){
 return <section className="last-message" role="dialog" aria-modal="true" aria-label="The Last Message">
   <button type="button" onClick={onClose}>← Return to archive</button>
   <article className="pressed-letter"><div className="pressed-flowers" aria-hidden="true"><span className="pressed-sprig sprig-a"><i/><b/><em/></span><span className="pressed-sprig sprig-b"><i/><b/><em/></span><span className="pressed-sprig sprig-c"><i/><b/><em/></span></div><small>Recovered personal record</small><h1>The Last Message</h1>{MESSAGE.split("\n\n").map((paragraph,i)=><p key={i}>{paragraph}</p>)}<div className="last-message-signoff">come and find me... am in here, in this abyss</div></article>
 </section>;
}
