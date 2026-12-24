// The buy buttons on the homepage.
import { say } from './api.js';
import { buyButtons } from './buy.js';

const box = document.getElementById('plans-msg');
buyButtons((message, button) => {
  // Right under the button that was pressed
  if (button) (button.closest('.who-foot') ?? button).after(box);
  say(box, message);
});
