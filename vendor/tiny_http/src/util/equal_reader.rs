use std::io::Read;
use std::io::Result as IoResult;
use std::sync::{
    atomic::{AtomicUsize, Ordering},
    Arc,
};

/// A `Reader` that reads exactly the number of bytes from a sub-reader.
///
/// If the limit is reached, it returns EOF. If the limit is not reached
/// when the destructor is called, the number of remaining bytes is left in `unread`.
pub struct EqualReader<R>
where
    R: Read,
{
    reader: R,
    size: usize,
    unread: Arc<AtomicUsize>,
}

impl<R> EqualReader<R>
where
    R: Read,
{
    pub fn new(reader: R, size: usize, unread: Arc<AtomicUsize>) -> EqualReader<R> {
        EqualReader {
            reader,
            size,
            unread,
        }
    }
}

impl<R> Read for EqualReader<R>
where
    R: Read,
{
    fn read(&mut self, buf: &mut [u8]) -> IoResult<usize> {
        if self.size == 0 {
            return Ok(0);
        }

        let buf = if buf.len() < self.size {
            buf
        } else {
            &mut buf[..self.size]
        };

        match self.reader.read(buf) {
            Ok(len) => {
                self.size -= len;
                Ok(len)
            }
            err @ Err(_) => err,
        }
    }
}

impl<R> Drop for EqualReader<R>
where
    R: Read,
{
    // Hitsu: what the request's handler left unread is only noted here. ClientConnection throws it away, in the
    // connection's own thread; doing it here kept a worker waiting for as long as the client liked, and set aside as
    // much memory as the client claimed to send.
    fn drop(&mut self) {
        self.unread.store(self.size, Ordering::SeqCst);
    }
}

#[cfg(test)]
mod tests {
    use super::{Arc, AtomicUsize, EqualReader, Ordering};
    use std::io::Read;

    #[test]
    fn test_limit() {
        use std::io::Cursor;

        let mut org_reader = Cursor::new("hello world".to_string().into_bytes());
        let unread = Arc::new(AtomicUsize::new(0));

        {
            let mut equal_reader = EqualReader::new(org_reader.by_ref(), 5, unread.clone());

            let mut string = String::new();
            equal_reader.read_to_string(&mut string).unwrap();
            assert_eq!(string, "hello");
        }

        let mut string = String::new();
        org_reader.read_to_string(&mut string).unwrap();
        assert_eq!(string, " world");
    }

    #[test]
    fn test_not_enough() {
        use std::io::Cursor;

        let mut org_reader = Cursor::new("hello world".to_string().into_bytes());
        let unread = Arc::new(AtomicUsize::new(0));

        {
            let mut equal_reader = EqualReader::new(org_reader.by_ref(), 5, unread.clone());

            let mut vec = [0];
            equal_reader.read_exact(&mut vec).unwrap();
            assert_eq!(vec[0], b'h');
        }

        // the rest of the five bytes is still there, and noted
        assert_eq!(unread.load(Ordering::SeqCst), 4);
        let mut string = String::new();
        org_reader.read_to_string(&mut string).unwrap();
        assert_eq!(string, "ello world");
    }
}
