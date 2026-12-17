"""Creates one demo user per role plus a small product catalogue, so the workflow can be demonstrated immediately.
The password comes from --password or the DEMO_PASSWORD environment variable (a Kubernetes Secret in production);
it is never stored in the repository. Safe to run repeatedly."""
import os

from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import Role, User
from apps.workflow.models import Product

DEMO_USERS = [
    ("admin", Role.ADMIN, "Ada", "Admin"),
    ("sales", Role.SALES, "Sara", "Sales"),
    ("director", Role.DIRECTOR, "Dawood", "Director"),
    ("inventory", Role.INVENTORY, "Imran", "Inventory"),
    ("accounts", Role.ACCOUNTS, "Aisha", "Accounts"),
]
DEMO_PRODUCTS = [
    ("LAP-DELL-5440", "Dell Latitude 5440 Laptop", "185000.00", 12),
    ("PRN-HP-M404", "HP LaserJet Pro Printer", "68000.00", 30),
    ("SW-CISCO-24", "Cisco 24-port Network Switch", "92000.00", 3),
    ("MON-LG-24", "LG 24 inch Monitor", "31000.00", 40),
    ("UPS-APC-1500", "APC 1500VA UPS", "54000.00", 8),
]


class Command(BaseCommand):
    help = "Create demo users (one per role) and sample products."

    def add_arguments(self, parser):
        parser.add_argument("--password", default=os.environ.get("DEMO_PASSWORD", ""))

    def handle(self, *args, **options):
        password = options["password"]
        if len(password) < 8:
            raise CommandError("Provide a password of at least 8 characters via --password or DEMO_PASSWORD.")
        for username, role, first, last in DEMO_USERS:
            user, _ = User.objects.get_or_create(username=username, defaults={"role": role, "first_name": first, "last_name": last,
                                                                                "email": f"{username}@example.com"})
            user.role, user.is_active = role, True
            user.set_password(password)
            user.save()
        for sku, name, price, stock in DEMO_PRODUCTS:
            Product.objects.get_or_create(sku=sku, defaults={"name": name, "unit_price": price, "stock_qty": stock})
        self.stdout.write(self.style.SUCCESS(f"Demo data ready: {len(DEMO_USERS)} users, {len(DEMO_PRODUCTS)} products."))
