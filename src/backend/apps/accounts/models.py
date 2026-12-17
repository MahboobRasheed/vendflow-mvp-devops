from django.contrib.auth.models import AbstractUser
from django.db import models


class Role(models.TextChoices):
    ADMIN = "ADMIN", "Administrator"
    SALES = "SALES", "Salesman"
    DIRECTOR = "DIRECTOR", "Director / Management"
    INVENTORY = "INVENTORY", "Inventory & Procurement"
    ACCOUNTS = "ACCOUNTS", "Accounts"


class User(AbstractUser):
    """Staff of the supplier company. The role decides which workflow steps the person may perform."""

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.SALES)
