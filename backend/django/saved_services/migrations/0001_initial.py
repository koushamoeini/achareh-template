from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = []
    operations = [
        migrations.CreateModel(
            name="SavedService",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("account_id", models.CharField(max_length=64)),
                ("service_id", models.CharField(max_length=180)),
            ],
            options={
                "constraints": [
                    models.UniqueConstraint(fields=("account_id", "service_id"), name="one_save_per_account_service"),
                ],
            },
        ),
    ]
