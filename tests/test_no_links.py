"""The repository holds files only: never a symbolic link (one once pointed ts/node_modules at a folder on one machine)."""
import os, subprocess, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class NoLinks(unittest.TestCase):
    def test_no_symbolic_link_is_tracked(self):
        out = subprocess.run(["git", "ls-files", "-s"], cwd=ROOT, capture_output=True, text=True).stdout
        links = [line.split("\t", 1)[1] for line in out.splitlines() if line.startswith("120000 ")]
        self.assertEqual(links, [], "remove these links from git and ignore them")


if __name__ == "__main__":
    unittest.main()
