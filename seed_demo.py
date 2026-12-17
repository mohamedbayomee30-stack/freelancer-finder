"""Create a disposable, local-only Freelancer Finder demo dataset.

Run with: python seed_demo.py --yes
The script refuses remote/production environments and non-empty databases.
"""
from __future__ import annotations

import argparse
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from app import COLLECTIONS, JsonDatabase, hash_password

DEMO_CLIENT_EMAIL = "client.demo@example.test"
DEMO_CLIENT_PASSWORD = "DemoClient2026!"
DEMO_FREELANCER_EMAIL = "freelancer.demo@example.test"
DEMO_FREELANCER_PASSWORD = "DemoTalent2026!"


def _timestamp(days_ago: int = 0) -> str:
    value = datetime.now(timezone.utc) - timedelta(days=days_ago)
    return value.isoformat(timespec="seconds").replace("+00:00", "Z")


def _ensure_local_demo_environment() -> None:
    production_markers = ("RAILWAY_ENVIRONMENT", "RAILWAY_PROJECT_ID", "RAILWAY_SERVICE_ID")
    if any(os.getenv(name) for name in production_markers):
        raise RuntimeError("Demo seeding is disabled in Railway environments.")
    if os.getenv("NODE_ENV", "").lower() == "production" or os.getenv("APP_ENV", "").lower() == "production":
        raise RuntimeError("Demo seeding is disabled when the application environment is production.")
    if os.getenv("SUPABASE_STATE_URL") or os.getenv("SUPABASE_APP_TOKEN"):
        raise RuntimeError("Demo seeding is disabled when a remote database is configured.")


def seed_demo(data_dir: Path | str | None = None, *, confirmed: bool = False) -> dict[str, dict[str, str]]:
    """Seed one local demo into an empty JSON database; never overwrite existing data."""
    if not confirmed:
        raise RuntimeError("Pass --yes to confirm creation of local demo accounts and sample records.")
    _ensure_local_demo_environment()

    target_dir = Path(data_dir or os.getenv("DATA_DIR", "data")).expanduser().resolve()
    database = JsonDatabase(target_dir)
    database.init()
    current = database.snapshot()
    if any(current.get(collection) for collection in COLLECTIONS):
        raise RuntimeError("The selected database is not empty. Demo seeding will not overwrite existing accounts or data.")

    client_id = "usr-demo-client"
    freelancer_ids = [
        "usr-demo-freelancer-web",
        "usr-demo-freelancer-design",
        "usr-demo-freelancer-ai",
    ]
    created = _timestamp()
    client = {
        "id": client_id, "name": "Demo Client", "email": DEMO_CLIENT_EMAIL,
        "passwordHash": hash_password(DEMO_CLIENT_PASSWORD), "role": "client",
        "avatar": "DC", "country": "EG", "balance": 0, "createdAt": created,
    }
    freelancer_specs = [
        {
            "user": {"id": freelancer_ids[0], "name": "Mariam Hassan", "email": "mariam.demo@example.test", "avatar": "MH"},
            "category": "Web development", "title_ar": "مطورة مواقع وتطبيقات",
            "title_en": "Web & app developer",
            "bio_ar": "أبني مواقع سريعة ومتجاوبة ولوحات تحكم سهلة الاستخدام.",
            "bio_en": "I build fast, responsive websites and practical dashboards.",
            "skills": ["HTML", "CSS", "JavaScript", "React"], "rate": 24,
        },
        {
            "user": {"id": freelancer_ids[1], "name": "Omar Adel", "email": "omar.demo@example.test", "avatar": "OA"},
            "category": "Graphic design", "title_ar": "مصمم جرافيك وهوية بصرية",
            "title_en": "Graphic designer & brand specialist",
            "bio_ar": "أصمم هويات بصرية واضحة ومحتوى بصري للسوشيال ميديا.",
            "bio_en": "I create clear brand identities and social media visuals.",
            "skills": ["Branding", "Photoshop", "Illustrator", "Social media"], "rate": 20,
        },
        {
            "user": {"id": freelancer_ids[2], "name": "Nour Samir", "email": "nour.demo@example.test", "avatar": "NS"},
            "category": "Data and artificial intelligence", "title_ar": "متخصصة بيانات وذكاء اصطناعي",
            "title_en": "Data & AI specialist",
            "bio_ar": "أحوّل البيانات إلى تقارير مفيدة ونماذج أولية ذكية.",
            "bio_en": "I turn data into useful insights and practical AI prototypes.",
            "skills": ["Python", "Data analysis", "Machine learning", "SQL"], "rate": 30,
        },
    ]
    users: list[dict[str, Any]] = [client]
    profiles: list[dict[str, Any]] = []
    for index, spec in enumerate(freelancer_specs):
        user = {
            **spec["user"], "passwordHash": hash_password(DEMO_FREELANCER_PASSWORD),
            "role": "freelancer", "country": "EG", "balance": 0, "createdAt": _timestamp(index + 1),
        }
        users.append(user)
        profiles.append({
            "id": f"fl-demo-{index + 1}", "userId": user["id"], "name": user["name"],
            "avatar": user["avatar"], "country": "EG", "category": spec["category"],
            "titleAr": spec["title_ar"], "titleEn": spec["title_en"],
            "experienceAr": "خبرة عملية في تنفيذ مشروعات متنوعة",
            "experienceEn": "Hands-on experience delivering practical projects",
            "bioAr": spec["bio_ar"], "bioEn": spec["bio_en"],
            "skills": spec["skills"], "tools": ["VS Code", "Figma"],
            "languages": ["Arabic", "English"], "hourlyRate": spec["rate"],
            "availabilityAr": "متاحة لاستقبال مشروعات جديدة",
            "availabilityEn": "Available for new projects",
            "responseTimeAr": "خلال يوم", "responseTimeEn": "Within a day",
            "workTypeAr": "مشروعات قصيرة وطويلة", "workTypeEn": "Short and long-term projects",
            "communicationPreferenceAr": "رسائل المنصة", "communicationPreferenceEn": "Platform messages",
            "servicesAr": ["تنفيذ", "استشارات"], "servicesEn": ["Delivery", "Consulting"],
            "profileComplete": True, "profileUpdatedAt": _timestamp(index + 1),
            "completedProjects": index,
        })

    projects = [
        {
            "id": "proj-demo-active", "clientId": client_id, "clientName": client["name"],
            "title": "تطوير موقع تعريفي للشركة", "category": "Web development",
            "budget": 850, "currency": "USD", "deadline": "2027-01-20",
            "status": "in-progress", "details": "موقع سريع ومتجاوب مع لوحة بسيطة لإدارة المحتوى.",
            "selectedFreelancerId": freelancer_ids[0], "selectedFreelancerName": "Mariam Hassan",
            "platformCommission": 85, "escrowFunded": False,
            "createdAt": _timestamp(5), "updatedAt": _timestamp(1),
        },
        {
            "id": "proj-demo-open", "clientId": client_id, "clientName": client["name"],
            "title": "تصميم هوية بصرية جديدة", "category": "Graphic design",
            "budget": 420, "currency": "USD", "deadline": "2027-01-28",
            "status": "open", "details": "شعار وألوان وخطوط وقوالب لمنشورات المنصات الاجتماعية.",
            "createdAt": _timestamp(2), "updatedAt": _timestamp(2),
        },
        {
            "id": "proj-demo-complete", "clientId": client_id, "clientName": client["name"],
            "title": "لوحة متابعة المبيعات", "category": "Data analysis",
            "budget": 600, "currency": "USD", "deadline": "2026-12-10",
            "status": "completed", "details": "لوحة تعرض مؤشرات المبيعات والاتجاهات الأساسية.",
            "selectedFreelancerId": freelancer_ids[1], "selectedFreelancerName": "Omar Adel",
            "platformCommission": 60, "escrowFunded": False,
            "createdAt": _timestamp(18), "updatedAt": _timestamp(8),
        },
    ]
    offers = [
        {
            "id": "off-demo-offered", "clientId": client_id, "clientName": client["name"],
            "freelancerUserId": freelancer_ids[1], "freelancerName": "Omar Adel",
            "title": "تصميم الهوية البصرية", "details": "دعوة لتقديم عرض لتصميم هوية الشركة.",
            "budget": 420, "freelancerOfferAmount": 390, "freelancerDeliveryDays": 8,
            "freelancerOfferMessage": "أستطيع تسليم الهوية كاملة مع ملفات الاستخدام.",
            "status": "offered", "createdAt": _timestamp(3), "updatedAt": _timestamp(1),
        },
        {
            "id": "off-demo-new", "clientId": client_id, "clientName": client["name"],
            "freelancerUserId": freelancer_ids[2], "freelancerName": "Nour Samir",
            "title": "نموذج أولي لتحليل البيانات", "details": "طلب عرض لتنظيف البيانات وإنشاء تقرير أولي.",
            "budget": 500, "status": "new", "createdAt": _timestamp(1), "updatedAt": _timestamp(1),
        },
    ]
    portfolios = [
        {"id": "port-demo-web", "freelancerUserId": freelancer_ids[0], "title": "موقع شركة ناشئة", "category": "Web", "description": "موقع عربي وإنجليزي متجاوب.", "link": "https://example.test/web", "createdAt": _timestamp(4)},
        {"id": "port-demo-brand", "freelancerUserId": freelancer_ids[1], "title": "هوية متجر إلكتروني", "category": "Branding", "description": "شعار ونظام ألوان وقوالب.", "link": "https://example.test/brand", "createdAt": _timestamp(6)},
        {"id": "port-demo-data", "freelancerUserId": freelancer_ids[2], "title": "تقرير مبيعات تفاعلي", "category": "Data", "description": "لوحة مؤشرات وتحليل اتجاهات.", "link": "https://example.test/data", "createdAt": _timestamp(7)},
    ]
    reviews = [
        {"id": "rev-demo-1", "projectId": "proj-demo-complete", "targetUserId": freelancer_ids[1],
         "authorId": client_id, "authorName": client["name"], "rating": 5,
         "comment": "تواصل ممتاز وتسليم منظم وجودة عالية.", "createdAt": _timestamp(7)},
    ]
    messages = [
        {"id": "msg-demo-1", "fromId": client_id, "fromName": client["name"], "fromRole": "client",
         "toId": freelancer_ids[0], "toName": "Mariam Hassan", "message": "أهلًا، هل يمكن مراجعة تفاصيل الموقع؟", "createdAt": _timestamp(1)},
        {"id": "msg-demo-2", "fromId": freelancer_ids[0], "fromName": "Mariam Hassan", "fromRole": "freelancer",
         "toId": client_id, "toName": client["name"], "message": "بالتأكيد، أرسل لك خطة التنفيذ اليوم.", "createdAt": _timestamp(0)},
        {"id": "msg-demo-3", "fromId": client_id, "fromName": client["name"], "fromRole": "client",
         "toId": freelancer_ids[1], "toName": "Omar Adel", "message": "أحببت عينات الهوية، أرسل لي اقتراحاتك.", "createdAt": _timestamp(2)},
    ]

    def populate(state: dict[str, Any]) -> None:
        state["users"] = users
        state["freelancers"] = profiles
        state["projects"] = projects
        state["offers"] = offers
        state["freelancerPortfolioProjects"] = portfolios
        state["reviews"] = reviews
        state["messages"] = messages

    database.mutate(populate)
    return {
        "client": {"email": DEMO_CLIENT_EMAIL, "password": DEMO_CLIENT_PASSWORD},
        "freelancer": {"email": DEMO_FREELANCER_EMAIL, "password": DEMO_FREELANCER_PASSWORD},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Create local-only Freelancer Finder sample accounts and records.")
    parser.add_argument("--yes", action="store_true", help="confirm seeding an empty local database")
    parser.add_argument("--data-dir", default=os.getenv("DATA_DIR", "data"), help="local JSON data directory")
    args = parser.parse_args()
    credentials = seed_demo(args.data_dir, confirmed=args.yes)
    print("Local demo data created.")
    print(f"Client: {credentials['client']['email']} / {credentials['client']['password']}")
    print(f"Freelancer: {credentials['freelancer']['email']} / {credentials['freelancer']['password']}")
    print("Do not use or deploy these demo credentials in a live environment.")


if __name__ == "__main__":
    main()
