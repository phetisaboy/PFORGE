import unittest

from services.jobs.lifecycle import State, transition


class LifecycleTests(unittest.TestCase):
    def test_happy_path(self):
        state = State.DRAFT
        for target in (State.AWAITING_APPROVAL, State.QUEUED,
                       State.RUNNING, State.SUCCEEDED):
            state = transition(state, target)
        self.assertEqual(state, State.SUCCEEDED)

    def test_cannot_skip_approval(self):
        with self.assertRaises(ValueError):
            transition(State.DRAFT, State.RUNNING)

    def test_terminal_states(self):
        for state in (State.SUCCEEDED, State.FAILED, State.CANCELLED):
            with self.assertRaises(ValueError):
                transition(state, State.QUEUED)

    def test_cancel(self):
        self.assertEqual(transition(State.QUEUED, State.CANCELLED), State.CANCELLED)


if __name__ == "__main__":
    unittest.main()
