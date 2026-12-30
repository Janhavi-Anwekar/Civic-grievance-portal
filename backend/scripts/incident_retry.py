"""Recover interrupted post-commit checks. Never reprocess officer decisions."""
from db.session import get_session_factory
from models.incident import Member
from services.incidents import process


def main():
    sessions = get_session_factory()
    with sessions() as db:
        ids = list(db.scalars(db.query(Member.complaint_id).filter_by(state="pending")
                              .order_by(Member.complaint_id).limit(250).statement))
    for cid in ids:
        process(cid)
    with sessions() as db:
        remaining = db.query(Member).filter_by(state="pending").count()
    print(f"Checked {len(ids)} pending reports; {remaining} remain")


if __name__ == "__main__":
    main()
