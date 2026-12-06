"""
Tests for tools/pronounce.py, with a fake phonemizer that wraps text in <…> so the tests show exactly
which parts the model reads and which are fixed.
Run: python3 -m unittest tools/test_pronounce.py
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pronounce as P  # noqa: E402

fake = lambda text: f"<{text}>"  # noqa: E731


class LetterATest(unittest.TestCase):
    def test_letter_a_is_named(self):
        self.assertEqual(P.phonemes("A is for apple.", fake), "ˈeɪ <is for apple>.")
        self.assertEqual(P.phonemes("A says ah, ah, ah.", fake), "ˈeɪ <says> ˈɑː, ˈɑː, ˈɑː.")
        self.assertEqual(P.phonemes("Find the small letter for A!", fake), "<Find the small letter for> ˈeɪ!")
        self.assertEqual(P.phonemes("A, like apple!", fake), "ˈeɪ, <like apple>!")

    def test_article_a_is_left_to_the_model(self):
        for phrase in ("A pair!", "A big smile is happy.", "A circle is round like a ball.", "A jack-in-the-box just popped up!"):
            self.assertFalse(any(kind == "ipa" for kind, _ in P.plan(phrase)), phrase)

    def test_letter_range(self):
        self.assertEqual(P.phonemes("You finished Letter sounds A–Z!", fake), "<You finished Letter sounds> ˈeɪ <to> zˈiː!")


class SoundsTest(unittest.TestCase):
    def test_short_vowels_and_held_sounds(self):
        self.assertEqual(P.phonemes("I says ih, ih, ih.", fake), "ˈaɪ <says> ˈɪ, ˈɪ, ˈɪ.")
        self.assertEqual(P.phonemes("F says fff, fff, fff.", fake), "ˈɛf <says> fff, fff, fff.")
        self.assertEqual(P.phonemes("O says o, o, o.", fake), "ˈoʊ <says> ˈɑ, ˈɑ, ˈɑ.")
        self.assertEqual(P.phonemes("X says ks, ks, ks.", fake), "ˈɛks <says> ks, ks, ks.")

    def test_letter_teams(self):
        self.assertEqual(P.phonemes("s h together say shhh, like a quiet finger on your lips.", fake),
                         "ˈɛs ˈeɪtʃ <together say> ʃʃʃ, <like a quiet finger on your lips>.")
        self.assertEqual(P.phonemes("o a together say oh, like the letter O.", fake),
                         "ˈoʊ ˈeɪ <together say> ˈoʊ, <like the letter> ˈoʊ.")
        self.assertEqual(P.phonemes("c k together say k, at the end of a word.", fake),
                         "sˈiː kˈeɪ <together say> k, <at the end of a word>.")


class TextTest(unittest.TestCase):
    def test_capitals_become_words(self):
        self.assertEqual(P.normalize("X is usually at the END of a word."), "X is usually at the end of a word.")
        self.assertEqual(P.normalize("Tap the BIGGEST one!"), "Tap the biggest one!")
        self.assertEqual(P.normalize("Learn your ABC"), "Learn your ABC")

    def test_ordinary_lines_are_untouched(self):
        expected = {
            "Hooray! You got 3 stars!": "<Hooray! You got 3 stars>!",
            "Who says “Moo”?": "<Who says “Moo>”?",
            "Can you find the cat's baby?": "<Can you find the cat's baby>?",
        }
        for phrase, want in expected.items():
            self.assertFalse(P.needs_fix(phrase), phrase)
            self.assertEqual(P.phonemes(phrase, fake), want)

    def test_every_letter_has_a_name(self):
        self.assertEqual(sorted(P.LETTER), [chr(c) for c in range(ord("A"), ord("Z") + 1)])


if __name__ == "__main__":
    unittest.main()
