from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("blog", "0003_postcomment_postrating")]
    operations = [
        migrations.AddField(
            model_name="postrating",
            name="account",
            field=models.UUIDField(blank=True, null=True),
        ),
        migrations.AddConstraint(
            model_name="postrating",
            constraint=models.UniqueConstraint(fields=("post", "account"), name="blog_rating_per_account"),
        ),
    ]
