from unittest.mock import patch
from uuid import uuid4

from django.test import Client, TestCase, override_settings

from .models import Post, PostRating


@override_settings(SAVED_SERVICES_ORIGINS=["http://127.0.0.1:3100"])
class BlogDiscussionTests(TestCase):
    def setUp(self):
        self.post = Post.objects.create(slug="sample", title="Sample", published=True)
        self.url = "/api/blog/sample/discussion"

    def send(self, browser, method, data):
        return getattr(browser, method)(
            self.url, data, content_type="application/json",
            HTTP_ORIGIN="http://127.0.0.1:3100",
        )

    @patch("blog.discussion.account_from_session")
    def test_vote_is_immutable_across_browsers_but_comments_and_replies_can_repeat(self, account):
        account.return_value = str(uuid4())
        first = self.send(self.client, "put", {"value": 4})
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()["ratings"]["mine"], 4)
        second_browser = Client()
        duplicate = self.send(second_browser, "put", {"value": 2})
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(duplicate.json()["ratings"]["mine"], 4)
        root = self.send(second_browser, "post", {"body": "نظر اول"})
        self.assertEqual(root.status_code, 201)
        self.assertEqual(self.send(second_browser, "post", {"body": "نظر دوم"}).status_code, 201)
        reply = self.send(second_browser, "post", {"body": "پاسخ", "parentId": root.json()["comment"]["id"]})
        self.assertEqual(reply.status_code, 201)
        article = second_browser.get(self.url).json()
        self.assertEqual(article["commentCount"], 3)
        self.assertEqual(article["ratings"]["count"], 1)

    def test_guests_can_comment_and_need_an_account_to_vote(self):
        self.assertEqual(self.send(self.client, "put", {"value": 2}).status_code, 401)
        self.assertEqual(self.send(self.client, "post", {"body": "نظر مهمان"}).status_code, 201)
        self.assertFalse(PostRating.objects.exists())
