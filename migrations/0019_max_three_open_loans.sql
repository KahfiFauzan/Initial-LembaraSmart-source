-- Maximum three concurrent open requests + issued books per member.
-- Existing members/books/loans are preserved; no row is deleted.
-- Pending counts as one slot. Active (including lost) counts as one slot.
CREATE TRIGGER IF NOT EXISTS trg_member_max_three_insert
BEFORE INSERT ON loan_requests
WHEN NEW.status IN ('pending','active')
BEGIN
  SELECT RAISE(ABORT,'member loan limit reached')
  WHERE (SELECT COUNT(*) FROM loan_requests
    WHERE user_id=NEW.user_id AND status IN ('pending','active')) >= 3;
END;

CREATE TRIGGER IF NOT EXISTS trg_member_max_three_update
BEFORE UPDATE OF user_id,status ON loan_requests
WHEN NEW.status IN ('pending','active') AND
  (OLD.status NOT IN ('pending','active') OR OLD.user_id<>NEW.user_id)
BEGIN
  SELECT RAISE(ABORT,'member loan limit reached')
  WHERE (SELECT COUNT(*) FROM loan_requests
    WHERE user_id=NEW.user_id AND id<>OLD.id
      AND status IN ('pending','active')) >= 3;
END;
